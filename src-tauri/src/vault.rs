//! Mantiene el índice igual que los archivos e importa carpetas de Markdown externas.

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
};

use chrono::{DateTime, SecondsFormat, Utc};
use rusqlite::{params, Connection};
use serde::Serialize;
use serde_yaml::{Mapping, Value};
use uuid::Uuid;
use walkdir::WalkDir;

use crate::{
    attachments, database,
    errors::AppError,
    filesystem::{markdown_document, parse_document, replace_atomically, safe_join, NoteDocument},
    folders,
    models::{Folder, Note},
    notes::{self, NewNote, NOTE_COLUMNS},
    state::AppState,
};

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub added: usize,
    pub updated: usize,
    pub restored: usize,
    pub folders: usize,
    pub files: usize,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub notes: usize,
    pub folders: usize,
    pub files: usize,
    pub skipped: usize,
    pub failed: Vec<String>,
}

fn text_field(metadata: &Mapping, key: &str) -> Option<String> {
    match metadata.get(key)? {
        Value::String(value) => Some(value.clone()),
        Value::Number(value) => Some(value.to_string()),
        _ => None,
    }
}

fn date_field(metadata: &Mapping, keys: &[&str]) -> Option<String> {
    keys.iter().find_map(|key| {
        DateTime::parse_from_rfc3339(&text_field(metadata, key)?)
            .ok()
            .map(|date| {
                date.with_timezone(&Utc)
                    .to_rfc3339_opts(SecondsFormat::Millis, true)
            })
    })
}

fn tags_field(metadata: &Mapping) -> Vec<String> {
    match metadata.get("tags").or_else(|| metadata.get("tag")) {
        Some(Value::Sequence(values)) => values
            .iter()
            .filter_map(|value| value.as_str().map(str::to_owned))
            .collect(),
        Some(Value::String(value)) => value
            .split([',', ' '])
            .filter(|tag| !tag.is_empty())
            .map(str::to_owned)
            .collect(),
        _ => Vec::new(),
    }
}

fn file_date(path: &Path) -> String {
    fs::metadata(path)
        .and_then(|data| data.modified())
        .map(|time| DateTime::<Utc>::from(time).to_rfc3339_opts(SecondsFormat::Millis, true))
        .unwrap_or_else(|_| notes::now())
}

fn relative_name(root: &Path, path: &Path) -> Option<String> {
    let relative = path.strip_prefix(root).ok()?;
    let parts: Option<Vec<&str>> = relative.iter().map(|part| part.to_str()).collect();
    Some(parts?.join("/"))
}

fn visible(entry: &walkdir::DirEntry) -> bool {
    entry.depth() == 0
        || !(entry.file_name().to_string_lossy().starts_with('.')
            || entry.file_name() == "node_modules")
}

fn is_markdown(path: &Path) -> bool {
    path.extension()
        .and_then(|value| value.to_str())
        .is_some_and(|value| value.eq_ignore_ascii_case("md"))
}

/// Compara la bóveda con el índice. Los archivos mandan; si falta un archivo, se
/// vuelve a escribir desde el índice para no perder la nota.
pub fn sync(state: &AppState) -> Result<SyncReport, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let mut report = SyncReport::default();
    sync_folders(state, &connection, &mut report)?;

    let known: HashMap<String, Note> = {
        let mut statement = connection.prepare(&format!("SELECT {NOTE_COLUMNS} FROM notes"))?;
        let rows = statement
            .query_map([], Note::from_row)?
            .collect::<Result<Vec<_>, _>>()?;
        rows.into_iter()
            .map(|note| (note.id.clone(), note))
            .collect()
    };
    let folder_ids: HashMap<String, String> = folders::all(&connection)?
        .into_iter()
        .map(|folder| (folder.relative_path, folder.id))
        .collect();
    let mut seen = HashSet::new();
    let mut found: Vec<(PathBuf, String, bool)> = Vec::new();
    for (root, deleted) in [(&state.notes_path, false), (&state.trash_path, true)] {
        let depth = if deleted { 1 } else { 64 };
        for entry in WalkDir::new(root)
            .max_depth(depth)
            .into_iter()
            .filter_entry(visible)
            .filter_map(Result::ok)
            .filter(|entry| entry.file_type().is_file() && is_markdown(entry.path()))
        {
            if let Some(relative) = relative_name(root, entry.path()) {
                let relative = if deleted {
                    format!("trash/{relative}")
                } else {
                    relative
                };
                found.push((entry.into_path(), relative, deleted));
            }
        }
    }
    // Primero los que siguen en su sitio, para reconocer duplicados sin confundirlos.
    found.sort_by_key(|(_, relative, _)| {
        !known.values().any(|note| note.relative_path == *relative)
    });

    for (path, relative, deleted) in found {
        let Ok(document) = fs::read_to_string(&path) else {
            continue;
        };
        let (metadata, body) = parse_document(&document);
        let id = text_field(&metadata, "id")
            .filter(|id| Uuid::parse_str(id).is_ok() && !seen.contains(id));
        let folder_id = relative
            .rsplit_once('/')
            .filter(|_| !deleted)
            .and_then(|(parent, _)| folder_ids.get(parent).cloned());
        let title = text_field(&metadata, "title").unwrap_or_else(|| {
            path.file_stem()
                .map(|stem| stem.to_string_lossy().into_owned())
                .unwrap_or_default()
        });
        let title = notes::valid_title(&title);
        let is_favorite = metadata.get("favorite").and_then(Value::as_bool);

        if let Some(note) = id.as_ref().and_then(|id| known.get(id)) {
            seen.insert(note.id.clone());
            let moved = note.relative_path != relative;
            let edited = note.content != body || note.title != title;
            let mut file_tags: Vec<String> = tags_field(&metadata)
                .iter()
                .filter_map(|tag| crate::markdown::clean_tag(tag))
                .map(|tag| tag.to_lowercase())
                .collect();
            file_tags.sort();
            file_tags.dedup();
            let mut index_tags = manual_tag_keys(&connection, &note.id)?;
            index_tags.sort();
            // Las notas de 1.2 no guardaban el favorito en el archivo.
            let favorite = is_favorite.unwrap_or(note.is_favorite);
            let retagged = file_tags != index_tags || favorite != note.is_favorite;
            if !(moved || edited || retagged) {
                continue;
            }
            let transaction = connection.transaction()?;
            transaction.execute(
                "UPDATE notes SET title = ?1, normalized_title = ?2, relative_path = ?3, folder_id = CASE WHEN ?4 THEN folder_id ELSE ?5 END, content = ?6, excerpt = ?7, content_hash = ?8, is_deleted = ?4, deleted_at = CASE WHEN ?4 THEN COALESCE(deleted_at, ?9) ELSE NULL END, updated_at = CASE WHEN ?10 THEN ?9 ELSE updated_at END, is_favorite = ?11 WHERE id = ?12",
                params![
                    title,
                    notes::normalized_title(&title),
                    relative,
                    deleted,
                    folder_id,
                    body,
                    notes::excerpt(&body),
                    notes::content_hash(&body),
                    notes::now(),
                    edited,
                    favorite,
                    note.id
                ],
            )?;
            transaction.execute("DELETE FROM note_tags WHERE note_id = ?1", [&note.id])?;
            for tag in tags_field(&metadata)
                .iter()
                .filter_map(|tag| crate::markdown::clean_tag(tag))
            {
                database::attach_tag(&transaction, &note.id, &tag, false)?;
            }
            database::index_knowledge(&transaction, &note.id, &body)?;
            transaction.commit()?;
            report.updated += 1;
            continue;
        }

        let new = NewNote {
            id: id.unwrap_or_else(|| Uuid::new_v4().to_string()),
            title,
            folder_id,
            prefix: "",
            content: body,
            tags: tags_field(&metadata),
            is_favorite: is_favorite.unwrap_or(false),
            created_at: date_field(&metadata, &["createdAt", "created"])
                .unwrap_or_else(|| file_date(&path)),
            updated_at: date_field(&metadata, &["updatedAt", "updated"])
                .unwrap_or_else(|| file_date(&path)),
            existing: None,
        };
        seen.insert(new.id.clone());
        let tags: Vec<String> = new
            .tags
            .iter()
            .filter_map(|tag| crate::markdown::clean_tag(tag))
            .collect();
        let updated = markdown_document(
            Some(&document),
            &NoteDocument {
                id: &new.id,
                title: &new.title,
                created_at: &new.created_at,
                updated_at: &new.updated_at,
                is_favorite: new.is_favorite,
                tags: &tags,
                content: &new.content,
            },
        )?;
        let transaction = connection.transaction()?;
        notes::insert_row(&transaction, &new, &relative, deleted)?;
        if updated != document {
            replace_atomically(&path, &updated)?.commit()?;
        }
        transaction.commit()?;
        report.added += 1;
    }

    for note in known.values().filter(|note| !seen.contains(&note.id)) {
        let root = if note.is_deleted {
            &state.vault_path
        } else {
            &state.notes_path
        };
        let path = safe_join(root, &note.relative_path)?;
        if path.exists() {
            continue;
        }
        let document = markdown_document(
            None,
            &NoteDocument {
                id: &note.id,
                title: &note.title,
                created_at: &note.created_at,
                updated_at: &note.updated_at,
                is_favorite: note.is_favorite,
                tags: &note.tags,
                content: &note.content,
            },
        )?;
        replace_atomically(&path, &document)?.commit()?;
        report.restored += 1;
    }
    report.files = attachments::register_missing(state, &connection)?;
    Ok(report)
}

fn manual_tag_keys(connection: &Connection, id: &str) -> Result<Vec<String>, AppError> {
    let mut statement = connection.prepare(
        "SELECT t.normalized_name FROM note_tags nt JOIN tags t ON t.id = nt.tag_id WHERE nt.note_id = ?1 AND nt.inline = 0",
    )?;
    let keys = statement
        .query_map([id], |row| row.get(0))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(keys)
}

fn sync_folders(
    state: &AppState,
    connection: &Connection,
    report: &mut SyncReport,
) -> Result<(), AppError> {
    let mut by_path: HashMap<String, String> = folders::all(connection)?
        .into_iter()
        .map(|folder| (folder.relative_path, folder.id))
        .collect();
    let manifest = folders::read_manifest(state);
    for entry in WalkDir::new(&state.notes_path)
        .min_depth(1)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(visible)
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_dir())
    {
        let Some(relative) = relative_name(&state.notes_path, entry.path()) else {
            continue;
        };
        if by_path.contains_key(&relative) {
            continue;
        }
        let parent_id = relative
            .rsplit_once('/')
            .and_then(|(parent, _)| by_path.get(parent).cloned());
        let directory = entry.file_name().to_string_lossy().into_owned();
        let remembered = manifest.iter().find(|item| item.relative_path == relative);
        let base_name = remembered.map_or_else(
            || {
                directory
                    .rsplit_once("--")
                    .filter(|(_, id)| id.len() == 8)
                    .map_or(directory.as_str(), |(name, _)| name)
                    .to_owned()
            },
            |item| item.name.clone(),
        );
        let base_name = notes::valid_title(&base_name);
        let mut name = base_name.clone();
        let mut copy = 2;
        while folders::find_by_name(connection, parent_id.as_deref(), &name)?.is_some() {
            name = format!("{base_name} ({copy})");
            copy += 1;
        }
        let id = remembered
            .map(|item| item.id.clone())
            .filter(|id| Uuid::parse_str(id).is_ok() && folders::get(connection, id).is_err())
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let timestamp = notes::now();
        folders::insert_row(
            connection,
            &Folder {
                id: id.clone(),
                name,
                parent_id,
                relative_path: relative.clone(),
                created_at: timestamp.clone(),
                updated_at: timestamp,
            },
        )?;
        by_path.insert(relative, id);
        report.folders += 1;
    }
    for relative in by_path.keys() {
        let path = safe_join(&state.notes_path, relative)?;
        fs::create_dir_all(path).map_err(|_| AppError::WriteFailed)?;
    }
    folders::write_manifest(state, connection)
}

/// Copia una carpeta de Markdown (por ejemplo, una bóveda de Obsidian) dentro de
/// Diamnote. Nunca modifica la carpeta de origen.
pub fn import(state: &AppState, source: &Path) -> Result<ImportReport, AppError> {
    let source = source.canonicalize().map_err(|_| AppError::InvalidPath)?;
    let vault = state
        .vault_path
        .canonicalize()
        .map_err(|_| AppError::InvalidPath)?;
    if !source.is_dir() || source.starts_with(&vault) || vault.starts_with(&source) {
        return Err(AppError::InvalidPath);
    }
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let mut report = ImportReport::default();

    let entries: Vec<_> = WalkDir::new(&source)
        .sort_by_file_name()
        .into_iter()
        .filter_entry(visible)
        .filter_map(Result::ok)
        .collect();
    // Obsidian enlaza los adjuntos solo por nombre, sin importar en qué carpeta estén.
    let mut files_by_name: HashMap<String, PathBuf> = HashMap::new();
    for entry in entries.iter().filter(|entry| entry.file_type().is_file()) {
        if !is_markdown(entry.path()) {
            files_by_name
                .entry(entry.file_name().to_string_lossy().to_lowercase())
                .or_insert_with(|| entry.path().to_path_buf());
        }
    }

    let root_name = source
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Importado".into());
    let mut folder_ids: HashMap<PathBuf, String> = HashMap::new();
    for entry in entries
        .iter()
        .filter(|entry| entry.file_type().is_file() && is_markdown(entry.path()))
    {
        let path = entry.path();
        let label = relative_name(&source, path).unwrap_or_else(|| "archivo".into());
        let outcome = import_note(
            state,
            &mut connection,
            &source,
            &root_name,
            path,
            &files_by_name,
            &mut folder_ids,
            &mut report,
        );
        match outcome {
            Ok(true) => report.notes += 1,
            Ok(false) => report.skipped += 1,
            Err(_) => report.failed.push(label),
        }
    }
    Ok(report)
}

#[allow(clippy::too_many_arguments)]
fn import_note(
    state: &AppState,
    connection: &mut Connection,
    source: &Path,
    root_name: &str,
    path: &Path,
    files_by_name: &HashMap<String, PathBuf>,
    folder_ids: &mut HashMap<PathBuf, String>,
    report: &mut ImportReport,
) -> Result<bool, AppError> {
    let document = fs::read_to_string(path).map_err(|_| AppError::InvalidPath)?;
    let directory = path.parent().ok_or(AppError::InvalidPath)?;
    let folder_id = import_folder(
        state, connection, source, root_name, directory, folder_ids, report,
    )?;
    let (metadata, body) = parse_document(&document);
    // En Obsidian el nombre del archivo es el título al que apuntan los enlaces.
    let title = notes::valid_title(
        &text_field(&metadata, "title")
            .filter(|_| metadata.contains_key("id") && metadata.contains_key("createdAt"))
            .or_else(|| {
                path.file_stem()
                    .map(|stem| stem.to_string_lossy().into_owned())
            })
            .unwrap_or_default(),
    );
    let already: i64 = connection.query_row(
        "SELECT COUNT(*) FROM notes WHERE is_deleted = 0 AND normalized_title = ?1 AND folder_id = ?2",
        params![notes::normalized_title(&title), folder_id],
        |row| row.get(0),
    )?;
    if already > 0 {
        return Ok(false);
    }
    let prefix = folders::folder_prefix(connection, Some(&folder_id))?;
    let note = notes::write_new(
        state,
        connection,
        &NewNote {
            id: Uuid::new_v4().to_string(),
            title,
            folder_id: Some(folder_id),
            prefix: &prefix,
            content: body.clone(),
            tags: tags_field(&metadata),
            is_favorite: metadata.get("favorite").and_then(Value::as_bool) == Some(true),
            created_at: date_field(&metadata, &["createdAt", "created"])
                .unwrap_or_else(|| file_date(path)),
            updated_at: file_date(path),
            existing: Some(&document),
        },
    )?;
    let mut copied: HashMap<PathBuf, String> = HashMap::new();
    let converted = convert_embeds(&body, |reference| {
        let file = locate(source, directory, reference, files_by_name)?;
        if let Some(path) = copied.get(&file) {
            return Some(path.clone());
        }
        let size = fs::metadata(&file).ok()?.len();
        if size > attachments::MAXIMUM_FILE_BYTES as u64 {
            return None;
        }
        let bytes = fs::read(&file).ok()?;
        let name = file.file_name()?.to_string_lossy().into_owned();
        let saved =
            attachments::save_locked(state, connection, "note", &note.id, &name, &bytes).ok()?;
        report.files += 1;
        copied.insert(file, saved.path.clone());
        Some(saved.path)
    });
    if converted != body {
        let stored = notes::get(connection, &note.id)?;
        let updated_at = stored.updated_at.clone();
        notes::replace_content(state, connection, &stored, &converted, &updated_at)?;
    }
    Ok(true)
}

fn import_folder(
    state: &AppState,
    connection: &Connection,
    source: &Path,
    root_name: &str,
    directory: &Path,
    folder_ids: &mut HashMap<PathBuf, String>,
    report: &mut ImportReport,
) -> Result<String, AppError> {
    if let Some(id) = folder_ids.get(directory) {
        return Ok(id.clone());
    }
    let (name, parent_id) = if directory == source {
        (root_name.to_owned(), None)
    } else {
        let parent = directory.parent().ok_or(AppError::InvalidPath)?;
        let parent_id = import_folder(
            state, connection, source, root_name, parent, folder_ids, report,
        )?;
        let name = directory
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        (name, Some(parent_id))
    };
    let name = notes::valid_title(&name);
    let id = match folders::find_by_name(connection, parent_id.as_deref(), &name)? {
        Some(folder) => folder.id,
        None => {
            report.folders += 1;
            folders::create_locked(state, connection, &name, parent_id)?.id
        }
    };
    folder_ids.insert(directory.to_path_buf(), id.clone());
    Ok(id)
}

/// Busca el adjunto sin salir nunca de la carpeta importada.
fn locate(
    source: &Path,
    directory: &Path,
    reference: &str,
    files_by_name: &HashMap<String, PathBuf>,
) -> Option<PathBuf> {
    let decoded = percent_encoding::percent_decode_str(reference)
        .decode_utf8()
        .ok()?
        .into_owned();
    let decoded = decoded.trim().trim_start_matches("./").replace('\\', "/");
    if decoded.contains("://") || decoded.starts_with("data:") {
        return None;
    }
    for base in [directory, source] {
        if let Ok(candidate) = base.join(decoded.trim_start_matches('/')).canonicalize() {
            if candidate.is_file() && candidate.starts_with(source) && !is_markdown(&candidate) {
                return Some(candidate);
            }
        }
    }
    let name = decoded.rsplit('/').next()?.to_lowercase();
    files_by_name.get(&name).cloned()
}

fn is_image(name: &str) -> bool {
    attachments::mime_type(name).starts_with("image/")
}

/// Convierte `![[foto.png|300]]`, `![x](foto.png)` y `[x](guia.pdf)` a referencias de Diamnote.
fn convert_embeds<F>(content: &str, mut resolve: F) -> String
where
    F: FnMut(&str) -> Option<String>,
{
    let mut output = String::with_capacity(content.len());
    let mut rest = content;
    while let Some(position) = rest.find('[') {
        let is_embed = position > 0 && rest.as_bytes()[position - 1] == b'!';
        let start = position - usize::from(is_embed);
        output.push_str(&rest[..start]);
        let tail = &rest[start..];
        let converted = if is_embed && tail.starts_with("![[") {
            tail.find("]]").and_then(|end| {
                let inner = &tail[3..end];
                let (target, option) = inner.split_once('|').unwrap_or((inner, ""));
                let path = resolve(target.split('#').next()?)?;
                let name = target.rsplit('/').next().unwrap_or(target);
                let markdown = if is_image(name) {
                    match option.trim().parse::<u32>() {
                        Ok(width) => {
                            format!("![{name}]({path} \"diamnote:align=center&width={width}\")")
                        }
                        Err(_) => format!("![{name}]({path})"),
                    }
                } else {
                    format!("[{name}]({path})")
                };
                Some((end + 2, markdown))
            })
        } else if tail.starts_with("[[") {
            None
        } else {
            markdown_link(tail).and_then(|(end, label, target, title)| {
                let path = resolve(target.trim_matches(['<', '>']))?;
                let mark = if is_embed { "!" } else { "" };
                Some((end, format!("{mark}[{label}]({path}{title})")))
            })
        };
        match converted {
            Some((length, markdown)) => {
                output.push_str(&markdown);
                rest = &tail[length..];
            }
            None => {
                let skip = usize::from(is_embed) + 1 + usize::from(tail.starts_with("[["));
                output.push_str(&tail[..skip]);
                rest = &tail[skip..];
            }
        }
    }
    output.push_str(rest);
    output
}

/// `[texto](destino "título")` al inicio de `text` → fin, texto, destino y título.
fn markdown_link(text: &str) -> Option<(usize, &str, &str, &str)> {
    let open = text.find('[')?;
    let close = text.find("](")?;
    let label = text.get(open + 1..close)?;
    if label.contains(['[', '\n']) {
        return None;
    }
    let inner_start = close + 2;
    let end = inner_start + text[inner_start..].find(')')?;
    let inner = &text[inner_start..end];
    if inner.contains('\n') {
        return None;
    }
    let (target, title) = match inner.find(" \"") {
        Some(index) => inner.split_at(index),
        None => (inner, ""),
    };
    Some((end + 1, label, target, title))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{models::CreateNoteInput, state::test_state};

    fn make(state: &AppState, title: &str, folder_id: Option<String>, content: &str) -> Note {
        notes::create(
            state,
            CreateNoteInput {
                title: Some(title.into()),
                folder_id,
                content: Some(content.into()),
                tags: None,
            },
        )
        .expect("note")
    }

    #[test]
    fn a_lost_index_is_rebuilt_from_the_files() {
        let (directory, state) = test_state();
        let folder = folders::create(&state, "Área Uno", None).expect("folder");
        let note = make(&state, "Clase", Some(folder.id.clone()), "[[Otra]] #tema");
        notes::set_favorite(&state, &note.id, true).expect("favorite");
        let binned = make(&state, "Vieja", None, "x");
        notes::trash(&state, &binned.id).expect("trash");
        fs::remove_dir_all(state.vault_path.join(".diamnote").join("nada")).ok();
        for suffix in ["", "-wal", "-shm"] {
            let _ = fs::remove_file(
                state
                    .database_path
                    .with_file_name(format!("diamnote.db{suffix}")),
            );
        }

        let state = AppState::open(directory.path()).expect("reopen");
        let report = sync(&state).expect("sync");
        assert_eq!((report.added, report.folders), (2, 1));
        let recovered = notes::get(&state.connect().expect("db"), &note.id).expect("note");
        assert_eq!(recovered.content, "[[Otra]] #tema");
        assert_eq!(recovered.folder_id.as_deref(), Some(folder.id.as_str()));
        assert!(recovered.is_favorite);
        assert_eq!(folders::list(&state).expect("folders")[0].name, "Área Uno");
        assert_eq!(notes::list(&state, Some("trash")).expect("trash").len(), 1);
        let again = sync(&state).expect("second sync");
        assert_eq!((again.added, again.updated, again.restored), (0, 0, 0));
    }

    #[test]
    fn outside_edits_new_files_and_missing_files_are_reconciled() {
        let (_directory, state) = test_state();
        let edited = make(&state, "Editada", None, "antes");
        let missing = make(&state, "Perdida", None, "contenido valioso");
        let path = state.notes_path.join(&edited.relative_path);
        let text = fs::read_to_string(&path).expect("file");
        fs::write(&path, text.replace("antes", "después")).expect("edit");
        fs::remove_file(state.notes_path.join(&missing.relative_path)).expect("remove");
        fs::write(state.notes_path.join("Suelta.md"), "hola").expect("new file");

        let report = sync(&state).expect("sync");
        assert_eq!((report.added, report.updated, report.restored), (1, 1, 1));
        let db = state.connect().expect("db");
        assert_eq!(
            notes::get(&db, &edited.id).expect("note").content,
            "después"
        );
        assert!(
            fs::read_to_string(state.notes_path.join(&missing.relative_path))
                .expect("restored")
                .contains("contenido valioso")
        );
    }

    #[test]
    fn copied_files_become_independent_notes() {
        let (_directory, state) = test_state();
        let note = make(&state, "Original", None, "x");
        let original = state.notes_path.join(&note.relative_path);
        fs::copy(&original, state.notes_path.join("aaa-copia.md")).expect("copy");
        assert_eq!(sync(&state).expect("sync").added, 1);
        let kept = notes::get(&state.connect().expect("db"), &note.id).expect("note");
        assert_eq!(kept.relative_path, note.relative_path);
        assert_eq!(notes::list(&state, None).expect("list").len(), 2);
    }

    #[test]
    fn importing_an_obsidian_vault_copies_notes_links_and_files() {
        let (_directory, state) = test_state();
        let origin = tempfile::tempdir().expect("origin");
        let root = origin.path().join("Mi bóveda");
        fs::create_dir_all(root.join("Cursos")).expect("folder");
        fs::create_dir_all(root.join("adjuntos")).expect("folder");
        fs::create_dir_all(root.join(".obsidian")).expect("hidden");
        fs::write(root.join(".obsidian/ignorar.md"), "no").expect("hidden note");
        fs::write(root.join("adjuntos/foto uno.png"), b"png").expect("image");
        fs::write(root.join("adjuntos/guia.pdf"), b"pdf").expect("pdf");
        let original = "---\ntags: [redes, linux]\naliases: [x]\n---\n[[Inicio]] ![[foto uno.png|300]] ![a](../adjuntos/foto%20uno.png) [guía](../adjuntos/guia.pdf) [web](https://a.cl) ![[No existe.png]]";
        fs::write(root.join("Cursos/Clase.md"), original).expect("note");
        fs::write(root.join("Inicio.md"), "Bienvenida").expect("note");

        let report = import(&state, &root).expect("import");
        assert_eq!(
            (report.notes, report.folders, report.files, report.skipped),
            (2, 2, 2, 0)
        );
        let list = notes::list(&state, None).expect("list");
        let lesson = list
            .iter()
            .find(|note| note.title == "Clase")
            .expect("lesson");
        let mut tags = lesson.tags.clone();
        tags.sort();
        assert_eq!(tags, ["linux", "redes"]);
        assert_eq!(lesson.content.matches("/assets/").count(), 3);
        assert!(lesson.content.contains("width=300"));
        assert!(lesson
            .content
            .contains("[web](https://a.cl) ![[No existe.png]]"));
        let file = fs::read_to_string(state.notes_path.join(&lesson.relative_path)).expect("file");
        assert!(file.contains("aliases:"));
        assert_eq!(
            fs::read_to_string(root.join("Cursos/Clase.md")).expect("untouched"),
            original
        );
        assert!(notes::links(&state)
            .expect("links")
            .iter()
            .any(|link| link.target == "Inicio" && link.target_id.is_some()));

        let again = import(&state, &root).expect("again");
        assert_eq!((again.notes, again.skipped, again.folders), (0, 2, 0));
    }

    #[test]
    fn the_vault_cannot_import_itself() {
        let (directory, state) = test_state();
        assert!(import(&state, &state.notes_path).is_err());
        assert!(import(&state, directory.path()).is_err());
    }
}
