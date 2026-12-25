use std::fs;

use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    errors::AppError,
    filesystem::{folder_directory_name, replace_atomically, safe_join},
    models::Folder,
    notes::{self, join_relative, now, valid_title},
    state::AppState,
};

const FOLDER_COLUMNS: &str = "id, name, parent_id, relative_path, created_at, updated_at";

pub fn get(connection: &Connection, id: &str) -> Result<Folder, AppError> {
    connection
        .query_row(
            &format!("SELECT {FOLDER_COLUMNS} FROM folders WHERE id = ?1"),
            [id],
            Folder::from_row,
        )
        .optional()?
        .ok_or(AppError::FolderNotFound)
}

pub fn folder_prefix(connection: &Connection, folder_id: Option<&str>) -> Result<String, AppError> {
    match folder_id {
        Some(id) => Ok(get(connection, id)?.relative_path),
        None => Ok(String::new()),
    }
}

pub fn all(connection: &Connection) -> Result<Vec<Folder>, AppError> {
    let mut statement = connection.prepare(&format!(
        "SELECT {FOLDER_COLUMNS} FROM folders ORDER BY relative_path COLLATE NOCASE"
    ))?;
    let folders = statement
        .query_map([], Folder::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(folders)
}

pub fn list(state: &AppState) -> Result<Vec<Folder>, AppError> {
    all(&state.connect()?)
}

/// Nombre legible de cada carpeta, para poder rehacer el índice desde los archivos.
#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ManifestEntry {
    pub id: String,
    pub name: String,
    pub relative_path: String,
}

pub fn read_manifest(state: &AppState) -> Vec<ManifestEntry> {
    fs::read_to_string(state.vault_path.join(".diamnote").join("folders.json"))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

pub fn write_manifest(state: &AppState, connection: &Connection) -> Result<(), AppError> {
    let entries: Vec<ManifestEntry> = all(connection)?
        .into_iter()
        .map(|folder| ManifestEntry {
            id: folder.id,
            name: folder.name,
            relative_path: folder.relative_path,
        })
        .collect();
    let text = serde_json::to_string_pretty(&entries).map_err(|_| AppError::WriteFailed)?;
    replace_atomically(
        &state.vault_path.join(".diamnote").join("folders.json"),
        &text,
    )?
    .commit()
}

pub fn find_by_name(
    connection: &Connection,
    parent_id: Option<&str>,
    name: &str,
) -> Result<Option<Folder>, AppError> {
    let key = name.to_lowercase();
    Ok(all(connection)?.into_iter().find(|folder| {
        folder.parent_id.as_deref() == parent_id && folder.name.to_lowercase() == key
    }))
}

fn name_available(
    connection: &Connection,
    parent_id: Option<&str>,
    name: &str,
    excluding_id: Option<&str>,
) -> Result<(), AppError> {
    match find_by_name(connection, parent_id, name)? {
        Some(folder) if Some(folder.id.as_str()) != excluding_id => Err(AppError::DuplicateFolder),
        _ => Ok(()),
    }
}

pub fn insert_row(connection: &Connection, folder: &Folder) -> Result<(), AppError> {
    connection.execute(
        "INSERT INTO folders(id, name, parent_id, relative_path, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            folder.id,
            folder.name,
            folder.parent_id,
            folder.relative_path,
            folder.created_at,
            folder.updated_at
        ],
    )?;
    Ok(())
}

pub fn create(state: &AppState, name: &str, parent_id: Option<String>) -> Result<Folder, AppError> {
    let _guard = state.writing();
    create_locked(state, &state.connect()?, name, parent_id)
}

pub fn create_locked(
    state: &AppState,
    connection: &Connection,
    name: &str,
    parent_id: Option<String>,
) -> Result<Folder, AppError> {
    let name = valid_title(name);
    name_available(connection, parent_id.as_deref(), &name, None)?;
    let id = Uuid::new_v4().to_string();
    let prefix = folder_prefix(connection, parent_id.as_deref())?;
    let relative_path = join_relative(&prefix, &folder_directory_name(&name, &id));
    let path = safe_join(&state.notes_path, &relative_path)?;
    fs::create_dir_all(&path).map_err(|_| AppError::WriteFailed)?;
    let timestamp = now();
    let folder = Folder {
        id,
        name,
        parent_id,
        relative_path,
        created_at: timestamp.clone(),
        updated_at: timestamp,
    };
    if let Err(error) = insert_row(connection, &folder) {
        let _ = fs::remove_dir(path);
        return Err(error);
    }
    write_manifest(state, connection)?;
    Ok(folder)
}

fn update_descendant_paths(
    transaction: &Transaction<'_>,
    old_prefix: &str,
    new_prefix: &str,
) -> rusqlite::Result<()> {
    // Se compara por prefijo exacto: LIKE trataría `_` y `%` del nombre como comodines.
    for table in ["folders", "notes"] {
        let active = if table == "notes" {
            " AND is_deleted = 0"
        } else {
            ""
        };
        transaction.execute(
            &format!(
                "UPDATE {table} SET relative_path = ?1 || substr(relative_path, length(?2) + 1) WHERE substr(relative_path, 1, length(?2) + 1) = ?2 || '/'{active}"
            ),
            params![new_prefix, old_prefix],
        )?;
    }
    Ok(())
}

fn relocate(
    state: &AppState,
    connection: &mut Connection,
    folder: &Folder,
    name: &str,
    parent_id: Option<String>,
) -> Result<Folder, AppError> {
    let prefix = folder_prefix(connection, parent_id.as_deref())?;
    let new_relative = join_relative(&prefix, &folder_directory_name(name, &folder.id));
    let old_path = safe_join(&state.notes_path, &folder.relative_path)?;
    let new_path = safe_join(&state.notes_path, &new_relative)?;
    if old_path != new_path {
        fs::create_dir_all(new_path.parent().ok_or(AppError::InvalidPath)?)
            .map_err(|_| AppError::WriteFailed)?;
        fs::rename(&old_path, &new_path).map_err(|_| AppError::WriteFailed)?;
    }
    let result = connection.transaction().and_then(|transaction| {
        transaction.execute(
            "UPDATE folders SET name = ?1, parent_id = ?2, relative_path = ?3, updated_at = ?4 WHERE id = ?5",
            params![name, parent_id, new_relative, now(), folder.id],
        )?;
        update_descendant_paths(&transaction, &folder.relative_path, &new_relative)?;
        transaction.commit()
    });
    if result.is_err() {
        if old_path != new_path {
            let _ = fs::rename(new_path, old_path);
        }
        return Err(AppError::DatabaseFailed);
    }
    write_manifest(state, connection)?;
    get(connection, &folder.id)
}

pub fn rename(state: &AppState, id: &str, name: &str) -> Result<Folder, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let folder = get(&connection, id)?;
    let name = valid_title(name);
    name_available(&connection, folder.parent_id.as_deref(), &name, Some(id))?;
    let parent_id = folder.parent_id.clone();
    relocate(state, &mut connection, &folder, &name, parent_id)
}

pub fn move_to(state: &AppState, id: &str, parent_id: Option<String>) -> Result<Folder, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let folder = get(&connection, id)?;
    let mut cursor = parent_id.clone();
    while let Some(candidate) = cursor {
        if candidate == id {
            return Err(AppError::FolderCycle);
        }
        cursor = get(&connection, &candidate)?.parent_id;
    }
    name_available(&connection, parent_id.as_deref(), &folder.name, Some(id))?;
    let name = folder.name.clone();
    relocate(state, &mut connection, &folder, &name, parent_id)
}

/// Elimina la carpeta y sus subcarpetas. Las notas van a la papelera, nunca se borran.
pub fn delete(state: &AppState, id: &str) -> Result<usize, AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let root = get(&connection, id)?;
    let prefix = format!("{}/", root.relative_path);
    let mut branch: Vec<Folder> = all(&connection)?
        .into_iter()
        .filter(|folder| folder.id == root.id || folder.relative_path.starts_with(&prefix))
        .collect();
    branch.sort_by_key(|folder| std::cmp::Reverse(folder.relative_path.matches('/').count()));

    let mut trashed = 0;
    for folder in &branch {
        let ids = {
            let mut statement = connection
                .prepare("SELECT id FROM notes WHERE folder_id = ?1 AND is_deleted = 0")?;
            let rows = statement
                .query_map([&folder.id], |row| row.get::<_, String>(0))?
                .collect::<Result<Vec<_>, _>>()?;
            rows
        };
        for note in ids {
            notes::trash_locked(state, &mut connection, &note)?;
            trashed += 1;
        }
    }
    let transaction = connection.transaction()?;
    for folder in &branch {
        transaction.execute(
            "UPDATE notes SET folder_id = NULL WHERE folder_id = ?1",
            [&folder.id],
        )?;
        transaction.execute("DELETE FROM folders WHERE id = ?1", [&folder.id])?;
        transaction.execute(
            "DELETE FROM graph_positions WHERE node_id = ?1",
            [&folder.id],
        )?;
    }
    transaction.commit()?;
    for folder in &branch {
        // Solo borra directorios vacíos: un archivo ajeno se queda donde está.
        let _ = fs::remove_dir(safe_join(&state.notes_path, &folder.relative_path)?);
    }
    write_manifest(state, &connection)?;
    Ok(trashed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{models::CreateNoteInput, state::test_state};

    #[test]
    fn moving_a_branch_keeps_notes_reachable_and_rejects_cycles() {
        let (_directory, state) = test_state();
        let parent = create(&state, "a_b", None).expect("parent");
        let child = create(&state, "Hija", Some(parent.id.clone())).expect("child");
        let other = create(&state, "Otra", None).expect("other");
        let note = notes::create(
            &state,
            CreateNoteInput {
                title: Some("Nota".into()),
                folder_id: Some(child.id.clone()),
                ..Default::default()
            },
        )
        .expect("note");

        assert!(matches!(
            move_to(&state, &parent.id, Some(child.id.clone())),
            Err(AppError::FolderCycle)
        ));
        move_to(&state, &parent.id, Some(other.id.clone())).expect("move");
        let moved = notes::get(&state.connect().expect("db"), &note.id).expect("note");
        assert!(state.notes_path.join(&moved.relative_path).exists());
        assert!(moved.relative_path.starts_with(&other.relative_path));
    }

    #[test]
    fn duplicate_names_are_rejected_ignoring_case_and_accents_kept() {
        let (_directory, state) = test_state();
        create(&state, "ÁREA", None).expect("folder");
        assert!(matches!(
            create(&state, "área", None),
            Err(AppError::DuplicateFolder)
        ));
    }

    #[test]
    fn deleting_a_folder_sends_its_notes_to_the_trash() {
        let (_directory, state) = test_state();
        let parent = create(&state, "Curso", None).expect("parent");
        let child = create(&state, "Módulo", Some(parent.id.clone())).expect("child");
        let note = notes::create(
            &state,
            CreateNoteInput {
                title: Some("Clase".into()),
                folder_id: Some(child.id),
                ..Default::default()
            },
        )
        .expect("note");
        assert_eq!(delete(&state, &parent.id).expect("delete"), 1);
        assert!(list(&state).expect("folders").is_empty());
        assert!(!state.notes_path.join(&parent.relative_path).exists());

        notes::restore(&state, &note.id).expect("restore");
        let restored = notes::get(&state.connect().expect("db"), &note.id).expect("note");
        assert_eq!(restored.folder_id, None);
        assert!(state.notes_path.join(&restored.relative_path).exists());
    }
}
