use std::{fs, path::Path};

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    database,
    errors::AppError,
    filesystem::{
        markdown_document, note_file_name, read_optional, replace_atomically, safe_join,
        NoteDocument,
    },
    folders::folder_prefix,
    markdown,
    models::{CreateNoteInput, Note, NoteLink, SearchHit, UpdateNoteInput},
    state::AppState,
};

pub const NOTE_COLUMNS: &str = "id, title, relative_path, folder_id, content, excerpt, is_favorite, is_deleted, created_at, updated_at, deleted_at, content_hash, (SELECT group_concat(t.name, char(31)) FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = notes.id) AS tags";

pub fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub fn normalized_title(title: &str) -> String {
    title.trim().to_lowercase()
}

pub fn valid_title(title: &str) -> String {
    // `|` separa el alias dentro de `[[Nota|alias]]`; no puede ser parte del título.
    let cleaned = title.replace('|', "-").replace(['\n', '\r'], " ");
    let trimmed: String = cleaned.trim().chars().take(200).collect();
    if trimmed.is_empty() {
        "Sin título".to_owned()
    } else {
        trimmed.trim_end().to_owned()
    }
}

pub fn excerpt(content: &str) -> Option<String> {
    let text = content
        .lines()
        .filter(|line| !line.trim_start().starts_with(":::"))
        .map(|line| {
            line.trim_start_matches(|character: char| {
                matches!(character, '#' | '>' | '-' | '*' | ' ')
            })
        })
        .collect::<Vec<_>>()
        .join(" ")
        .replace("[[", "")
        .replace("]]", "");
    let compact = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!compact.is_empty()).then(|| compact.chars().take(180).collect())
}

pub fn content_hash(content: &str) -> String {
    format!("{:x}", Sha256::digest(content.as_bytes()))
}

pub fn join_relative(prefix: &str, name: &str) -> String {
    if prefix.is_empty() {
        name.to_owned()
    } else {
        format!("{prefix}/{name}")
    }
}

pub fn get(connection: &Connection, id: &str) -> Result<Note, AppError> {
    connection
        .query_row(
            &format!("SELECT {NOTE_COLUMNS} FROM notes WHERE id = ?1"),
            [id],
            Note::from_row,
        )
        .optional()?
        .ok_or(AppError::NoteNotFound)
}

fn manual_tags(connection: &Connection, id: &str) -> Result<Vec<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT t.name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = ?1 AND nt.inline = 0 ORDER BY t.normalized_name",
    )?;
    let tags = statement
        .query_map([id], |row| row.get(0))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(tags)
}

fn note_path(state: &AppState, note: &Note) -> Result<std::path::PathBuf, AppError> {
    if note.is_deleted {
        safe_join(&state.vault_path, &note.relative_path)
    } else {
        safe_join(&state.notes_path, &note.relative_path)
    }
}

pub fn list(state: &AppState, filter: Option<&str>) -> Result<Vec<Note>, AppError> {
    let connection = state.connect()?;
    let (condition, limit) = match filter.unwrap_or("all") {
        "all" => ("is_deleted = 0", ""),
        "recent" => ("is_deleted = 0", " LIMIT 30"),
        "favorites" => ("is_deleted = 0 AND is_favorite = 1", ""),
        "trash" => ("is_deleted = 1", ""),
        _ => return Err(AppError::InvalidPath),
    };
    let mut statement = connection.prepare(&format!(
        "SELECT {NOTE_COLUMNS} FROM notes WHERE {condition} ORDER BY updated_at DESC{limit}"
    ))?;
    let notes = statement
        .query_map([], Note::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(notes)
}

pub struct NewNote<'a> {
    pub id: String,
    pub title: String,
    pub folder_id: Option<String>,
    pub prefix: &'a str,
    pub content: String,
    pub tags: Vec<String>,
    pub is_favorite: bool,
    pub created_at: String,
    pub updated_at: String,
    /// Front matter original que se debe conservar al importar.
    pub existing: Option<&'a str>,
}

/// Inserta la fila y su conocimiento derivado; el archivo ya debe existir.
pub fn insert_row(
    connection: &Connection,
    note: &NewNote<'_>,
    relative_path: &str,
    is_deleted: bool,
) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO notes(id, title, normalized_title, relative_path, folder_id, content, excerpt, is_favorite, is_deleted, created_at, updated_at, deleted_at, content_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            note.id,
            note.title,
            normalized_title(&note.title),
            relative_path,
            note.folder_id,
            note.content,
            excerpt(&note.content),
            note.is_favorite,
            is_deleted,
            note.created_at,
            note.updated_at,
            is_deleted.then(now),
            content_hash(&note.content),
        ],
    )?;
    for tag in note.tags.iter().filter_map(|tag| markdown::clean_tag(tag)) {
        database::attach_tag(connection, &note.id, &tag, false)?;
    }
    database::index_knowledge(connection, &note.id, &note.content)
}

pub fn write_new(
    state: &AppState,
    connection: &mut Connection,
    note: &NewNote<'_>,
) -> Result<Note, AppError> {
    let relative_path = join_relative(note.prefix, &note_file_name(&note.title, &note.id));
    let absolute_path = safe_join(&state.notes_path, &relative_path)?;
    let tags: Vec<String> = note
        .tags
        .iter()
        .filter_map(|tag| markdown::clean_tag(tag))
        .collect();
    let document = markdown_document(
        note.existing,
        &NoteDocument {
            id: &note.id,
            title: &note.title,
            created_at: &note.created_at,
            updated_at: &note.updated_at,
            is_favorite: note.is_favorite,
            tags: &tags,
            content: &note.content,
        },
    )?;
    let replacement = replace_atomically(&absolute_path, &document)?;
    let transaction = connection.transaction()?;
    let result = insert_row(&transaction, note, &relative_path, false)
        .and_then(|()| transaction.commit().map_err(AppError::from));
    if let Err(error) = result {
        replacement.rollback();
        return Err(error);
    }
    replacement.commit()?;
    get(connection, &note.id)
}

pub fn create(state: &AppState, input: CreateNoteInput) -> Result<Note, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let prefix = folder_prefix(&connection, input.folder_id.as_deref())?;
    let timestamp = now();
    write_new(
        state,
        &mut connection,
        &NewNote {
            id: Uuid::new_v4().to_string(),
            title: valid_title(input.title.as_deref().unwrap_or("Sin título")),
            folder_id: input.folder_id,
            prefix: &prefix,
            content: input.content.unwrap_or_default(),
            tags: input.tags.unwrap_or_default(),
            is_favorite: false,
            created_at: timestamp.clone(),
            updated_at: timestamp,
            existing: None,
        },
    )
}

/// Cambia solo el contenido y deja la fecha que se indique (se usa al importar).
pub fn replace_content(
    state: &AppState,
    connection: &mut Connection,
    note: &Note,
    content: &str,
    updated_at: &str,
) -> Result<(), AppError> {
    write_note(state, connection, note, &note.title, content, updated_at)
}

/// Guarda título y contenido de una nota: archivo e índice quedan iguales o no cambia nada.
fn write_note(
    state: &AppState,
    connection: &mut Connection,
    current: &Note,
    title: &str,
    content: &str,
    timestamp: &str,
) -> Result<(), AppError> {
    let prefix = if current.is_deleted {
        "trash".to_owned()
    } else {
        folder_prefix(connection, current.folder_id.as_deref())?
    };
    let relative_path = join_relative(&prefix, &note_file_name(title, &current.id));
    let old_path = note_path(state, current)?;
    let root: &Path = if current.is_deleted {
        &state.vault_path
    } else {
        &state.notes_path
    };
    let new_path = safe_join(root, &relative_path)?;
    let tags = manual_tags(connection, &current.id)?;
    let document = markdown_document(
        read_optional(&old_path).as_deref(),
        &NoteDocument {
            id: &current.id,
            title,
            created_at: &current.created_at,
            updated_at: timestamp,
            is_favorite: current.is_favorite,
            tags: &tags,
            content,
        },
    )?;
    let replacement = replace_atomically(&new_path, &document)?;
    let transaction = connection.transaction()?;
    let result = (|| {
        let changed = transaction.execute(
            "UPDATE notes SET title = ?1, normalized_title = ?2, relative_path = ?3, content = ?4, excerpt = ?5, updated_at = ?6, content_hash = ?7 WHERE id = ?8 AND updated_at = ?9",
            params![
                title,
                normalized_title(title),
                relative_path,
                content,
                excerpt(content),
                timestamp,
                content_hash(content),
                current.id,
                current.updated_at
            ],
        )?;
        if changed != 1 {
            return Err(AppError::Conflict);
        }
        database::index_knowledge(&transaction, &current.id, content)?;
        transaction.commit().map_err(AppError::from)
    })();
    if let Err(error) = result {
        replacement.rollback();
        return Err(error);
    }
    replacement.commit()?;
    if old_path != new_path && old_path.exists() {
        fs::remove_file(old_path).map_err(|_| AppError::WriteFailed)?;
    }
    Ok(())
}

pub fn update(state: &AppState, id: &str, input: &UpdateNoteInput) -> Result<Note, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let current = get(&connection, id)?;
    if current.updated_at != input.expected_updated_at {
        return Err(AppError::Conflict);
    }
    let title = valid_title(&input.title);
    // Un enlace de la nota a sí misma también sigue el cambio de título.
    let renamed = title != current.title;
    let content = if renamed && title_is_unique(&connection, &current)? {
        markdown::rename_links(&input.content, &current.title, &title)
            .unwrap_or_else(|| input.content.clone())
    } else {
        input.content.clone()
    };
    write_note(state, &mut connection, &current, &title, &content, &now())?;
    if renamed {
        follow_rename(state, &mut connection, &current, &title)?;
    }
    get(&connection, id)
}

fn title_is_unique(connection: &Connection, note: &Note) -> Result<bool, AppError> {
    let others: i64 = connection.query_row(
        "SELECT COUNT(*) FROM notes WHERE is_deleted = 0 AND normalized_title = ?1 AND id != ?2",
        params![normalized_title(&note.title), note.id],
        |row| row.get(0),
    )?;
    Ok(others == 0)
}

/// Actualiza los enlaces de las demás notas cuando una cambia de título.
fn follow_rename(
    state: &AppState,
    connection: &mut Connection,
    previous: &Note,
    title: &str,
) -> Result<(), AppError> {
    if !title_is_unique(connection, previous)? {
        return Ok(());
    }
    let key = normalized_title(&previous.title);
    let sources = {
        let mut statement = connection.prepare(&format!(
            "SELECT {NOTE_COLUMNS} FROM notes WHERE id != ?1 AND id IN (SELECT source_id FROM links WHERE target_key = ?2 OR base_key = ?2)"
        ))?;
        let rows = statement
            .query_map(params![previous.id, key], Note::from_row)?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };
    for source in sources {
        if let Some(content) = markdown::rename_links(&source.content, &previous.title, title) {
            write_note(state, connection, &source, &source.title, &content, &now())?;
        }
    }
    Ok(())
}

/// Reescribe solo los metadatos del archivo (etiquetas y favorito).
fn rewrite_metadata(state: &AppState, connection: &Connection, id: &str) -> Result<(), AppError> {
    let note = get(connection, id)?;
    let path = note_path(state, &note)?;
    let tags = manual_tags(connection, id)?;
    let document = markdown_document(
        read_optional(&path).as_deref(),
        &NoteDocument {
            id,
            title: &note.title,
            created_at: &note.created_at,
            updated_at: &note.updated_at,
            is_favorite: note.is_favorite,
            tags: &tags,
            content: &note.content,
        },
    )?;
    replace_atomically(&path, &document)?.commit()
}

fn change_metadata<F>(state: &AppState, id: &str, change: F) -> Result<Note, AppError>
where
    F: FnOnce(&Transaction<'_>) -> Result<(), AppError>,
{
    let _guard = state.writing();
    let mut connection = state.connect()?;
    get(&connection, id)?;
    let transaction = connection.transaction()?;
    change(&transaction)?;
    rewrite_metadata(state, &transaction, id)?;
    transaction.commit()?;
    get(&connection, id)
}

pub fn set_favorite(state: &AppState, id: &str, is_favorite: bool) -> Result<Note, AppError> {
    change_metadata(state, id, |transaction| {
        transaction.execute(
            "UPDATE notes SET is_favorite = ?1 WHERE id = ?2",
            params![is_favorite, id],
        )?;
        Ok(())
    })
}

pub fn set_tags(state: &AppState, id: &str, tags: &[String]) -> Result<Note, AppError> {
    change_metadata(state, id, |transaction| {
        let content: String =
            transaction.query_row("SELECT content FROM notes WHERE id = ?1", [id], |row| {
                row.get(0)
            })?;
        transaction.execute("DELETE FROM note_tags WHERE note_id = ?1", [id])?;
        for tag in tags.iter().filter_map(|tag| markdown::clean_tag(tag)) {
            database::attach_tag(transaction, id, &tag, false)?;
        }
        database::index_knowledge(transaction, id, &content)
    })
}

fn move_file_with_transaction<F>(
    connection: &mut Connection,
    old_path: &Path,
    new_path: &Path,
    update: F,
) -> Result<(), AppError>
where
    F: FnOnce(&Transaction<'_>) -> rusqlite::Result<usize>,
{
    let parent = new_path.parent().ok_or(AppError::InvalidPath)?;
    fs::create_dir_all(parent).map_err(|_| AppError::WriteFailed)?;
    fs::rename(old_path, new_path).map_err(|_| AppError::WriteFailed)?;
    let result = connection.transaction().and_then(|transaction| {
        update(&transaction)?;
        transaction.commit()
    });
    if result.is_err() {
        let _ = fs::rename(new_path, old_path);
        return Err(AppError::DatabaseFailed);
    }
    Ok(())
}

pub fn move_to_folder(
    state: &AppState,
    id: &str,
    folder_id: Option<String>,
) -> Result<Note, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let current = get(&connection, id)?;
    if current.is_deleted {
        return Err(AppError::InvalidPath);
    }
    let prefix = folder_prefix(&connection, folder_id.as_deref())?;
    let relative_path = join_relative(&prefix, &note_file_name(&current.title, id));
    if relative_path == current.relative_path {
        return Ok(current);
    }
    let old_path = safe_join(&state.notes_path, &current.relative_path)?;
    let new_path = safe_join(&state.notes_path, &relative_path)?;
    // Mover no cambia el contenido, así que no altera la fecha de modificación.
    move_file_with_transaction(&mut connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET folder_id = ?1, relative_path = ?2 WHERE id = ?3",
            params![folder_id, relative_path, id],
        )
    })?;
    get(&connection, id)
}

pub fn trash(state: &AppState, id: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    trash_locked(state, &mut connection, id)
}

pub fn trash_locked(
    state: &AppState,
    connection: &mut Connection,
    id: &str,
) -> Result<(), AppError> {
    let note = get(connection, id)?;
    if note.is_deleted {
        return Ok(());
    }
    let old_path = safe_join(&state.notes_path, &note.relative_path)?;
    let trash_relative = format!("trash/{}", note_file_name(&note.title, id));
    let new_path = safe_join(&state.vault_path, &trash_relative)?;
    let timestamp = now();
    move_file_with_transaction(connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET relative_path = ?1, original_relative_path = ?2, is_deleted = 1, deleted_at = ?3 WHERE id = ?4",
            params![trash_relative, note.relative_path, timestamp, id],
        )
    })
}

pub fn restore(state: &AppState, id: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let note = get(&connection, id)?;
    if !note.is_deleted {
        return Ok(());
    }
    let prefix = folder_prefix(&connection, note.folder_id.as_deref())?;
    let restored_relative = join_relative(&prefix, &note_file_name(&note.title, id));
    let old_path = safe_join(&state.vault_path, &note.relative_path)?;
    let new_path = safe_join(&state.notes_path, &restored_relative)?;
    move_file_with_transaction(&mut connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET relative_path = ?1, original_relative_path = NULL, is_deleted = 0, deleted_at = NULL WHERE id = ?2",
            params![restored_relative, id],
        )
    })
}

pub fn delete_permanently(state: &AppState, id: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let note = get(&connection, id)?;
    if !note.is_deleted {
        return Err(AppError::DeleteFailed);
    }
    let path = safe_join(&state.vault_path, &note.relative_path)?;
    let assets_path = safe_join(&state.assets_path, id)?;
    let mut set_aside: Vec<(std::path::PathBuf, std::path::PathBuf)> = Vec::new();
    let undo = |moved: &[(std::path::PathBuf, std::path::PathBuf)]| {
        for (original, temporary) in moved {
            let _ = fs::rename(temporary, original);
        }
    };
    for original in [path, assets_path] {
        // Un archivo que ya no está no debe impedir vaciar la papelera.
        if !original.exists() {
            continue;
        }
        let temporary = state
            .trash_path
            .join(format!(".delete-{}.tmp", Uuid::new_v4()));
        if fs::rename(&original, &temporary).is_err() {
            undo(&set_aside);
            return Err(AppError::DeleteFailed);
        }
        set_aside.push((original, temporary));
    }
    let result = connection.transaction().and_then(|transaction| {
        transaction.execute("DELETE FROM attachments WHERE owner_id = ?1", [id])?;
        transaction.execute("DELETE FROM graph_positions WHERE node_id = ?1", [id])?;
        transaction.execute("DELETE FROM notes WHERE id = ?1", [id])?;
        transaction.commit()
    });
    if result.is_err() {
        undo(&set_aside);
        return Err(AppError::DatabaseFailed);
    }
    for (_, temporary) in set_aside {
        if temporary.is_dir() {
            let _ = fs::remove_dir_all(temporary);
        } else {
            let _ = fs::remove_file(temporary);
        }
    }
    database::remove_orphan_tags(&connection)
}

pub fn links(state: &AppState) -> Result<Vec<NoteLink>, AppError> {
    let connection = state.connect()?;
    let mut statement = connection.prepare(
        "SELECT l.source_id, l.target, COALESCE(
           (SELECT id FROM notes WHERE is_deleted = 0 AND normalized_title = l.target_key ORDER BY updated_at DESC LIMIT 1),
           (SELECT id FROM notes WHERE is_deleted = 0 AND normalized_title = l.base_key ORDER BY updated_at DESC LIMIT 1)
         ) AS target_id
         FROM links l JOIN notes s ON s.id = l.source_id WHERE s.is_deleted = 0",
    )?;
    let links = statement
        .query_map([], |row| {
            Ok(NoteLink {
                source_id: row.get(0)?,
                target: row.get(1)?,
                target_id: row.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(links)
}

/// Palabras de la consulta listas para FTS5, sin operadores ni comillas del usuario.
fn words(query: &str) -> Vec<String> {
    query
        .split(|character: char| !character.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

pub fn all_words(query: &str) -> Option<String> {
    let words = words(query);
    (!words.is_empty()).then(|| {
        words
            .iter()
            .map(|word| format!("\"{word}\"*"))
            .collect::<Vec<_>>()
            .join(" AND ")
    })
}

const COMMON_WORDS: &[&str] = &[
    "que",
    "qué",
    "como",
    "cómo",
    "cual",
    "cuál",
    "cuales",
    "cuáles",
    "para",
    "por",
    "con",
    "sin",
    "los",
    "las",
    "del",
    "una",
    "uno",
    "unos",
    "unas",
    "esta",
    "este",
    "esto",
    "estos",
    "estas",
    "sobre",
    "entre",
    "desde",
    "hasta",
    "son",
    "ser",
    "fue",
    "hay",
    "más",
    "mas",
    "pero",
    "sus",
    "mis",
    "tus",
    "nos",
    "les",
    "donde",
    "dónde",
    "cuando",
    "cuándo",
    "tengo",
    "tiene",
    "dime",
    "explica",
    "explícame",
    "notas",
    "nota",
    "the",
    "and",
    "what",
    "how",
];

/// Consulta amplia para la IA: basta con que aparezca alguna palabra importante.
pub fn any_word(query: &str) -> Option<String> {
    let all = words(query);
    let relevant: Vec<_> = all
        .iter()
        .filter(|word| word.chars().count() > 2 && !COMMON_WORDS.contains(&word.as_str()))
        .collect();
    let chosen: Vec<_> = if relevant.is_empty() {
        all.iter().collect()
    } else {
        relevant
    };
    (!chosen.is_empty()).then(|| {
        chosen
            .iter()
            .map(|word| format!("\"{word}\"*"))
            .collect::<Vec<_>>()
            .join(" OR ")
    })
}

pub fn search_hits(
    connection: &Connection,
    expression: &str,
    limit: i64,
) -> Result<Vec<SearchHit>, AppError> {
    let mut hits = Vec::new();
    let sources = [
        (
            "note",
            "SELECT n.id, n.title, snippet(notes_fts, 1, '', '', '…', 16) FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid WHERE notes_fts MATCH ?1 AND n.is_deleted = 0 ORDER BY bm25(notes_fts, 8.0, 1.0) LIMIT ?2",
        ),
        (
            "attachment",
            "SELECT a.id, a.file_name, COALESCE(snippet(attachments_fts, 1, '', '', '…', 16), '') FROM attachments_fts JOIN attachments a ON a.rowid = attachments_fts.rowid WHERE attachments_fts MATCH ?1 AND NOT EXISTS (SELECT 1 FROM notes n WHERE n.id = a.owner_id AND n.is_deleted = 1) ORDER BY bm25(attachments_fts, 4.0, 1.0) LIMIT ?2",
        ),
    ];
    for (kind, sql) in sources {
        let mut statement = connection.prepare(sql)?;
        let rows = statement
            .query_map(params![expression, limit], |row| {
                Ok(SearchHit {
                    kind,
                    id: row.get(0)?,
                    title: row.get(1)?,
                    snippet: row.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        hits.extend(rows);
    }
    Ok(hits)
}

pub fn search(state: &AppState, query: &str) -> Result<Vec<SearchHit>, AppError> {
    match all_words(query) {
        Some(expression) => search_hits(&state.connect()?, &expression, 100),
        None => Ok(Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{folders, state::test_state};

    fn make(state: &AppState, title: &str, content: &str) -> Note {
        create(
            state,
            CreateNoteInput {
                title: Some(title.into()),
                content: Some(content.into()),
                ..Default::default()
            },
        )
        .expect("note")
    }

    fn save(state: &AppState, note: &Note, title: &str, content: &str) -> Note {
        update(
            state,
            &note.id,
            &UpdateNoteInput {
                title: title.into(),
                content: content.into(),
                expected_updated_at: note.updated_at.clone(),
            },
        )
        .expect("update")
    }

    fn file(state: &AppState, note: &Note) -> String {
        fs::read_to_string(state.notes_path.join(&note.relative_path)).expect("file")
    }

    #[test]
    fn file_and_index_hold_the_same_note() {
        let (_directory, state) = test_state();
        let note = make(&state, "Docker", "Contenedores #devops");
        assert!(file(&state, &note).ends_with("Contenedores #devops"));
        assert_eq!(note.tags, ["devops"]);

        let edited = save(&state, &note, "Docker básico", "Nuevo");
        assert!(file(&state, &edited).ends_with("Nuevo"));
        assert!(!state.notes_path.join(&note.relative_path).exists());
        assert!(edited.tags.is_empty());
    }

    #[test]
    fn a_stale_save_is_rejected_without_touching_the_file() {
        let (_directory, state) = test_state();
        let note = make(&state, "Uno", "original");
        let result = update(
            &state,
            &note.id,
            &UpdateNoteInput {
                title: "Uno".into(),
                content: "pisado".into(),
                expected_updated_at: "2020-01-01T00:00:00.000Z".into(),
            },
        );
        assert!(matches!(result, Err(AppError::Conflict)));
        assert!(file(&state, &note).ends_with("original"));
    }

    #[test]
    fn moving_a_note_or_renaming_its_folder_does_not_block_the_next_save() {
        let (_directory, state) = test_state();
        let folder = folders::create(&state, "Redes", None).expect("folder");
        let note = make(&state, "Uno", "texto");
        move_to_folder(&state, &note.id, Some(folder.id.clone())).expect("move");
        folders::rename(&state, &folder.id, "Redes y Linux").expect("rename");
        let saved = save(&state, &note, "Uno", "texto nuevo");
        assert!(file(&state, &saved).ends_with("texto nuevo"));
    }

    #[test]
    fn renaming_a_note_updates_the_links_that_point_to_it() {
        let (_directory, state) = test_state();
        let docker = make(&state, "Docker", "");
        let source = make(&state, "Clase 1", "Ver [[docker|la guía]]");
        save(&state, &docker, "Podman", "");

        let connection = state.connect().expect("connection");
        let source = get(&connection, &source.id).expect("source");
        assert_eq!(source.content, "Ver [[Podman|la guía]]");
        assert!(file(&state, &source).contains("[[Podman|la guía]]"));
        assert_eq!(
            links(&state).expect("links")[0].target_id.as_deref(),
            Some(docker.id.as_str())
        );
    }

    #[test]
    fn duplicated_titles_never_redirect_links() {
        let (_directory, state) = test_state();
        make(&state, "Java", "");
        let twin = make(&state, "Java", "");
        let source = make(&state, "Fuente", "[[Java]]");
        save(&state, &twin, "JavaScript", "");
        let connection = state.connect().expect("connection");
        assert_eq!(
            get(&connection, &source.id).expect("source").content,
            "[[Java]]"
        );
    }

    #[test]
    fn links_to_missing_notes_connect_when_the_note_appears() {
        let (_directory, state) = test_state();
        make(&state, "Fuente", "[[Futura]]");
        assert_eq!(links(&state).expect("links")[0].target_id, None);
        let future = make(&state, "futura", "");
        assert_eq!(
            links(&state).expect("links")[0].target_id.as_deref(),
            Some(future.id.as_str())
        );
        trash(&state, &future.id).expect("trash");
        assert_eq!(links(&state).expect("links")[0].target_id, None);
    }

    #[test]
    fn tags_and_favorites_live_in_the_markdown_file() {
        let (_directory, state) = test_state();
        let note = make(&state, "Uno", "con #enlinea");
        let tagged =
            set_tags(&state, &note.id, &["Mi curso".into(), "#redes".into()]).expect("tags");
        let mut tags = tagged.tags.clone();
        tags.sort();
        assert_eq!(tags, ["Mi-curso", "enlinea", "redes"]);
        set_favorite(&state, &note.id, true).expect("favorite");
        let document = file(&state, &tagged);
        assert!(document.contains("- Mi-curso") && document.contains("favorite: true"));
        assert_eq!(tagged.updated_at, note.updated_at);
    }

    #[test]
    fn search_ignores_accents_and_operators() {
        let (_directory, state) = test_state();
        make(&state, "Canción", "Ñandú corre rápido");
        for query in ["cancion", "RAPIDO", "ñan", "\"corre* OR (", "corre rapido"] {
            let found = search(&state, query).expect("search");
            let expected = usize::from(query != "\"corre* OR (");
            assert_eq!(found.len(), expected, "{query}");
        }
        assert!(search(&state, "  ***  ").expect("search").is_empty());
    }

    #[test]
    fn trash_restore_and_final_deletion() {
        let (_directory, state) = test_state();
        let note = make(&state, "Uno", "texto");
        trash(&state, &note.id).expect("trash");
        assert!(search(&state, "texto").expect("search").is_empty());
        restore(&state, &note.id).expect("restore");
        assert!(state.notes_path.join(&note.relative_path).exists());
        assert!(delete_permanently(&state, &note.id).is_err());
        trash(&state, &note.id).expect("trash");
        delete_permanently(&state, &note.id).expect("delete");
        assert!(list(&state, Some("trash")).expect("list").is_empty());
    }
}
