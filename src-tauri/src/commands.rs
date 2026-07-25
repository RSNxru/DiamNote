use std::{fs, path::PathBuf};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::State;
use uuid::Uuid;

use crate::{
    database,
    errors::AppError,
    filesystem::{
        folder_directory_name, markdown_document, note_file_name, read_optional,
        replace_atomically, replace_bytes_atomically, safe_join, slugify,
    },
    models::{
        CreateFolderInput, CreateNoteInput, Folder, ImageAttachment, Note, SaveImageInput,
        UpdateNoteInput,
    },
    AppState,
};

const NOTE_COLUMNS: &str = "id, title, relative_path, folder_id, content, excerpt, is_favorite, is_deleted, created_at, updated_at, deleted_at, content_hash";
const FOLDER_COLUMNS: &str = "id, name, parent_id, relative_path, created_at, updated_at";
const MAXIMUM_IMAGE_BYTES: usize = 10 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    schema_version: i64,
    vault_path: String,
}

fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn normalized_title(title: &str) -> String {
    title.trim().to_lowercase()
}

fn valid_title(title: &str) -> String {
    let trimmed: String = title.trim().chars().take(200).collect();
    if trimmed.is_empty() {
        "Sin título".to_owned()
    } else {
        trimmed
    }
}

fn excerpt(content: &str) -> Option<String> {
    let text = content
        .lines()
        .map(|line| {
            line.trim_start_matches(|character: char| {
                matches!(character, '#' | '>' | '-' | '*' | ' ')
            })
        })
        .collect::<Vec<_>>()
        .join(" ");
    let compact = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!compact.is_empty()).then(|| compact.chars().take(180).collect())
}

fn content_hash(content: &str) -> String {
    format!("{:x}", Sha256::digest(content.as_bytes()))
}

fn image_format(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        Some(("png", "image/png"))
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some(("jpg", "image/jpeg"))
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some(("gif", "image/gif"))
    } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        Some(("webp", "image/webp"))
    } else {
        None
    }
}

fn validated_image_path(markdown_path: &str) -> Result<&str, AppError> {
    let relative = markdown_path
        .strip_prefix("/assets/")
        .ok_or(AppError::InvalidPath)?;
    let components = std::path::Path::new(relative)
        .components()
        .collect::<Vec<_>>();
    if components.len() != 2
        || Uuid::parse_str(&components[0].as_os_str().to_string_lossy()).is_err()
    {
        return Err(AppError::InvalidPath);
    }
    Ok(markdown_path.trim_start_matches('/'))
}

fn get_note(connection: &Connection, id: &str) -> Result<Note, AppError> {
    connection
        .query_row(
            &format!("SELECT {NOTE_COLUMNS} FROM notes WHERE id = ?1"),
            [id],
            Note::from_row,
        )
        .optional()?
        .ok_or(AppError::NoteNotFound)
}

fn get_folder(connection: &Connection, id: &str) -> Result<Folder, AppError> {
    connection
        .query_row(
            &format!("SELECT {FOLDER_COLUMNS} FROM folders WHERE id = ?1"),
            [id],
            Folder::from_row,
        )
        .optional()?
        .ok_or(AppError::FolderNotFound)
}

fn folder_prefix(connection: &Connection, folder_id: Option<&str>) -> Result<String, AppError> {
    match folder_id {
        Some(id) => Ok(get_folder(connection, id)?.relative_path),
        None => Ok(String::new()),
    }
}

fn join_relative(prefix: &str, name: &str) -> String {
    if prefix.is_empty() {
        name.to_owned()
    } else {
        format!("{prefix}/{name}")
    }
}

fn folder_name_available(
    connection: &Connection,
    parent_id: Option<&str>,
    name: &str,
    excluding_id: Option<&str>,
) -> Result<(), AppError> {
    let count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM folders WHERE COALESCE(parent_id, '') = COALESCE(?1, '') AND lower(name) = lower(?2) AND (?3 IS NULL OR id != ?3)",
        params![parent_id, name, excluding_id],
        |row| row.get(0),
    )?;
    if count > 0 {
        Err(AppError::DuplicateFolder)
    } else {
        Ok(())
    }
}

#[tauri::command]
pub fn initialize_app(state: State<'_, AppState>) -> Result<StorageInfo, AppError> {
    let connection = database::open(&state.database_path)?;
    let schema_version =
        connection.query_row("SELECT MAX(version) FROM schema_migrations", [], |row| {
            row.get(0)
        })?;
    Ok(StorageInfo {
        schema_version,
        vault_path: state.vault_path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn list_notes(
    filter: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<Note>, AppError> {
    let connection = database::open(&state.database_path)?;
    let condition = match filter.as_deref().unwrap_or("all") {
        "all" | "recent" => "is_deleted = 0",
        "favorites" => "is_deleted = 0 AND is_favorite = 1",
        "trash" => "is_deleted = 1",
        _ => return Err(AppError::InvalidPath),
    };
    let limit = if filter.as_deref() == Some("recent") {
        " LIMIT 30"
    } else {
        ""
    };
    let sql = format!(
        "SELECT {NOTE_COLUMNS} FROM notes WHERE {condition} ORDER BY updated_at DESC{limit}"
    );
    let mut statement = connection.prepare(&sql)?;
    let notes = statement
        .query_map([], Note::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(notes)
}

#[tauri::command]
pub fn get_note_by_id(id: String, state: State<'_, AppState>) -> Result<Option<Note>, AppError> {
    let connection = database::open(&state.database_path)?;
    match get_note(&connection, &id) {
        Ok(note) => Ok(Some(note)),
        Err(AppError::NoteNotFound) => Ok(None),
        Err(error) => Err(error),
    }
}

#[tauri::command]
pub fn create_note(input: CreateNoteInput, state: State<'_, AppState>) -> Result<Note, AppError> {
    let mut connection = database::open(&state.database_path)?;
    let id = Uuid::new_v4().to_string();
    let title = valid_title(input.title.as_deref().unwrap_or("Sin título"));
    let timestamp = now();
    let prefix = folder_prefix(&connection, input.folder_id.as_deref())?;
    let relative_path = join_relative(&prefix, &note_file_name(&title, &id));
    let absolute_path = safe_join(&state.notes_path, &relative_path)?;
    let body = String::new();
    let document = markdown_document(None, &id, &title, &timestamp, &timestamp, &body)?;
    let replacement = replace_atomically(&absolute_path, &document)?;

    let transaction = connection.transaction()?;
    if transaction
        .execute(
            "INSERT INTO notes(id, title, normalized_title, relative_path, folder_id, content, excerpt, created_at, updated_at, content_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL, ?7, ?7, ?8)",
            params![id, title, normalized_title(&title), relative_path, input.folder_id, body, timestamp, content_hash(&body)],
        )
        .and_then(|_| transaction.commit())
        .is_err()
    {
        replacement.rollback();
        return Err(AppError::DatabaseFailed);
    }
    replacement.commit()?;
    get_note(&connection, &id)
}

#[tauri::command]
pub fn update_note(
    id: String,
    input: UpdateNoteInput,
    state: State<'_, AppState>,
) -> Result<Note, AppError> {
    let mut connection = database::open(&state.database_path)?;
    let current = get_note(&connection, &id)?;
    if current.updated_at != input.expected_updated_at {
        return Err(AppError::Conflict);
    }
    let title = valid_title(&input.title);
    let timestamp = now();
    let prefix = if current.is_deleted {
        "trash".to_owned()
    } else {
        folder_prefix(&connection, current.folder_id.as_deref())?
    };
    let relative_path = join_relative(&prefix, &note_file_name(&title, &id));
    let old_path = if current.is_deleted {
        safe_join(&state.vault_path, &current.relative_path)?
    } else {
        safe_join(&state.notes_path, &current.relative_path)?
    };
    let new_path = if current.is_deleted {
        safe_join(&state.vault_path, &relative_path)?
    } else {
        safe_join(&state.notes_path, &relative_path)?
    };
    let existing = read_optional(&old_path);
    let document = markdown_document(
        existing.as_deref(),
        &id,
        &title,
        &current.created_at,
        &timestamp,
        &input.content,
    )?;
    let replacement = replace_atomically(&new_path, &document)?;
    let transaction = connection.transaction()?;
    if transaction
        .execute(
            "UPDATE notes SET title = ?1, normalized_title = ?2, relative_path = ?3, content = ?4, excerpt = ?5, updated_at = ?6, content_hash = ?7 WHERE id = ?8 AND updated_at = ?9",
            params![title, normalized_title(&title), relative_path, input.content, excerpt(&input.content), timestamp, content_hash(&input.content), id, input.expected_updated_at],
        )
        .and_then(|changed| if changed == 1 { transaction.commit() } else { Err(rusqlite::Error::QueryReturnedNoRows) })
        .is_err()
    {
        replacement.rollback();
        return Err(AppError::Conflict);
    }
    replacement.commit()?;
    if old_path != new_path && old_path.exists() {
        fs::remove_file(old_path).map_err(|_| AppError::WriteFailed)?;
    }
    get_note(&connection, &id)
}

fn move_file_with_transaction<F>(
    connection: &mut Connection,
    old_path: &PathBuf,
    new_path: &PathBuf,
    update: F,
) -> Result<(), AppError>
where
    F: FnOnce(&Transaction<'_>) -> rusqlite::Result<usize>,
{
    let parent = new_path.parent().ok_or(AppError::InvalidPath)?;
    fs::create_dir_all(parent).map_err(|_| AppError::WriteFailed)?;
    fs::rename(old_path, new_path).map_err(|_| AppError::WriteFailed)?;
    let transaction = connection.transaction()?;
    if update(&transaction)
        .and_then(|_| transaction.commit())
        .is_err()
    {
        let _ = fs::rename(new_path, old_path);
        return Err(AppError::DatabaseFailed);
    }
    Ok(())
}

#[tauri::command]
pub fn move_note(
    id: String,
    folder_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Note, AppError> {
    let mut connection = database::open(&state.database_path)?;
    let current = get_note(&connection, &id)?;
    if current.is_deleted {
        return Err(AppError::InvalidPath);
    }
    let prefix = folder_prefix(&connection, folder_id.as_deref())?;
    let relative_path = join_relative(&prefix, &note_file_name(&current.title, &id));
    if relative_path == current.relative_path {
        return Ok(current);
    }
    let old_path = safe_join(&state.notes_path, &current.relative_path)?;
    let new_path = safe_join(&state.notes_path, &relative_path)?;
    let timestamp = now();
    move_file_with_transaction(&mut connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET folder_id = ?1, relative_path = ?2, updated_at = ?3 WHERE id = ?4",
            params![folder_id, relative_path, timestamp, id],
        )
    })?;
    get_note(&connection, &id)
}

#[tauri::command]
pub fn set_note_favorite(
    id: String,
    is_favorite: bool,
    state: State<'_, AppState>,
) -> Result<Note, AppError> {
    let connection = database::open(&state.database_path)?;
    let changed = connection.execute(
        "UPDATE notes SET is_favorite = ?1 WHERE id = ?2",
        params![is_favorite, id],
    )?;
    if changed == 0 {
        return Err(AppError::NoteNotFound);
    }
    get_note(&connection, &id)
}

#[tauri::command]
pub fn move_note_to_trash(id: String, state: State<'_, AppState>) -> Result<(), AppError> {
    let mut connection = database::open(&state.database_path)?;
    let note = get_note(&connection, &id)?;
    if note.is_deleted {
        return Ok(());
    }
    let old_path = safe_join(&state.notes_path, &note.relative_path)?;
    let trash_relative = format!("trash/{}", note_file_name(&note.title, &id));
    let new_path = safe_join(&state.vault_path, &trash_relative)?;
    let timestamp = now();
    move_file_with_transaction(&mut connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET relative_path = ?1, original_relative_path = ?2, is_deleted = 1, deleted_at = ?3, updated_at = ?3 WHERE id = ?4",
            params![trash_relative, note.relative_path, timestamp, id],
        )
    })
}

#[tauri::command]
pub fn restore_note(id: String, state: State<'_, AppState>) -> Result<(), AppError> {
    let mut connection = database::open(&state.database_path)?;
    let note = get_note(&connection, &id)?;
    if !note.is_deleted {
        return Ok(());
    }
    let prefix = folder_prefix(&connection, note.folder_id.as_deref())?;
    let restored_relative = join_relative(&prefix, &note_file_name(&note.title, &id));
    let old_path = safe_join(&state.vault_path, &note.relative_path)?;
    let new_path = safe_join(&state.notes_path, &restored_relative)?;
    let timestamp = now();
    move_file_with_transaction(&mut connection, &old_path, &new_path, |transaction| {
        transaction.execute(
            "UPDATE notes SET relative_path = ?1, original_relative_path = NULL, is_deleted = 0, deleted_at = NULL, updated_at = ?2 WHERE id = ?3",
            params![restored_relative, timestamp, id],
        )
    })
}

#[tauri::command]
pub fn delete_note_permanently(id: String, state: State<'_, AppState>) -> Result<(), AppError> {
    let mut connection = database::open(&state.database_path)?;
    let note = get_note(&connection, &id)?;
    if !note.is_deleted {
        return Err(AppError::DeleteFailed);
    }
    let path = safe_join(&state.vault_path, &note.relative_path)?;
    let temporary = state
        .trash_path
        .join(format!(".delete-{}.tmp", Uuid::new_v4()));
    fs::rename(&path, &temporary).map_err(|_| AppError::DeleteFailed)?;
    let assets_path = safe_join(&state.assets_path, &id)?;
    let assets_temporary = assets_path.exists().then(|| {
        state
            .trash_path
            .join(format!(".delete-assets-{}.tmp", Uuid::new_v4()))
    });
    if let Some(ref temporary_assets) = assets_temporary {
        if fs::rename(&assets_path, temporary_assets).is_err() {
            let _ = fs::rename(&temporary, &path);
            return Err(AppError::DeleteFailed);
        }
    }
    let transaction = connection.transaction()?;
    if transaction
        .execute("DELETE FROM notes WHERE id = ?1", [&id])
        .and_then(|_| transaction.commit())
        .is_err()
    {
        let _ = fs::rename(&temporary, &path);
        if let Some(ref temporary_assets) = assets_temporary {
            let _ = fs::rename(temporary_assets, &assets_path);
        }
        return Err(AppError::DatabaseFailed);
    }
    let _ = fs::remove_file(temporary);
    if let Some(temporary_assets) = assets_temporary {
        let _ = fs::remove_dir_all(temporary_assets);
    }
    Ok(())
}

#[tauri::command]
pub fn search_notes(query: String, state: State<'_, AppState>) -> Result<Vec<Note>, AppError> {
    let connection = database::open(&state.database_path)?;
    let escaped = query
        .trim()
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    if escaped.is_empty() {
        return list_notes(Some("all".into()), state);
    }
    let pattern = format!("%{escaped}%");
    let sql = format!(
        "SELECT {NOTE_COLUMNS} FROM notes WHERE is_deleted = 0 AND (normalized_title LIKE lower(?1) ESCAPE '\\' OR content LIKE ?1 ESCAPE '\\') ORDER BY updated_at DESC LIMIT 200"
    );
    let mut statement = connection.prepare(&sql)?;
    let notes = statement
        .query_map([pattern], Note::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(notes)
}

#[tauri::command]
pub fn save_note_image(
    note_id: String,
    input: SaveImageInput,
    state: State<'_, AppState>,
) -> Result<ImageAttachment, AppError> {
    Uuid::parse_str(&note_id).map_err(|_| AppError::InvalidPath)?;
    let connection = database::open(&state.database_path)?;
    let note = get_note(&connection, &note_id)?;
    if note.is_deleted {
        return Err(AppError::InvalidPath);
    }
    if input.bytes.len() > MAXIMUM_IMAGE_BYTES {
        return Err(AppError::ImageTooLarge);
    }
    let (extension, mime_type) = image_format(&input.bytes).ok_or(AppError::InvalidImage)?;
    if input.mime_type != mime_type {
        return Err(AppError::InvalidImage);
    }
    let original_stem = std::path::Path::new(&input.file_name)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("imagen");
    let file_name = format!(
        "{}-{}.{}",
        Uuid::new_v4(),
        slugify(original_stem, "imagen"),
        extension
    );
    let relative_path = format!("assets/{note_id}/{file_name}");
    let absolute_path = safe_join(&state.vault_path, &relative_path)?;
    replace_bytes_atomically(&absolute_path, &input.bytes)?.commit()?;
    Ok(ImageAttachment {
        markdown_path: format!("/{relative_path}"),
        mime_type: mime_type.to_owned(),
    })
}

#[tauri::command]
pub fn read_note_image(
    markdown_path: String,
    state: State<'_, AppState>,
) -> Result<String, AppError> {
    let relative_path = validated_image_path(&markdown_path)?;
    let absolute_path = safe_join(&state.vault_path, relative_path)?;
    let bytes = fs::read(absolute_path).map_err(|_| AppError::ImageNotFound)?;
    if bytes.len() > MAXIMUM_IMAGE_BYTES {
        return Err(AppError::ImageTooLarge);
    }
    let (_, mime_type) = image_format(&bytes).ok_or(AppError::InvalidImage)?;
    Ok(format!("data:{mime_type};base64,{}", BASE64.encode(bytes)))
}

#[tauri::command]
pub fn list_folders(state: State<'_, AppState>) -> Result<Vec<Folder>, AppError> {
    let connection = database::open(&state.database_path)?;
    let mut statement = connection.prepare(&format!(
        "SELECT {FOLDER_COLUMNS} FROM folders ORDER BY relative_path COLLATE NOCASE"
    ))?;
    let folders = statement
        .query_map([], Folder::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(folders)
}

#[tauri::command]
pub fn create_folder(
    input: CreateFolderInput,
    state: State<'_, AppState>,
) -> Result<Folder, AppError> {
    let connection = database::open(&state.database_path)?;
    let name = valid_title(&input.name);
    folder_name_available(&connection, input.parent_id.as_deref(), &name, None)?;
    let id = Uuid::new_v4().to_string();
    let prefix = folder_prefix(&connection, input.parent_id.as_deref())?;
    let relative_path = join_relative(&prefix, &folder_directory_name(&name, &id));
    let path = safe_join(&state.notes_path, &relative_path)?;
    fs::create_dir_all(&path).map_err(|_| AppError::WriteFailed)?;
    let timestamp = now();
    if connection
        .execute(
            "INSERT INTO folders(id, name, parent_id, relative_path, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![id, name, input.parent_id, relative_path, timestamp],
        )
        .is_err()
    {
        let _ = fs::remove_dir(path);
        return Err(AppError::DatabaseFailed);
    }
    get_folder(&connection, &id)
}

fn update_descendant_paths(
    transaction: &Transaction<'_>,
    old_prefix: &str,
    new_prefix: &str,
    timestamp: &str,
) -> rusqlite::Result<()> {
    let folder_pattern = format!("{old_prefix}/%");
    transaction.execute(
        "UPDATE folders SET relative_path = ?1 || substr(relative_path, length(?2) + 1), updated_at = ?3 WHERE relative_path LIKE ?4",
        params![new_prefix, old_prefix, timestamp, folder_pattern],
    )?;
    transaction.execute(
        "UPDATE notes SET relative_path = ?1 || substr(relative_path, length(?2) + 1), updated_at = ?3 WHERE is_deleted = 0 AND relative_path LIKE ?4",
        params![new_prefix, old_prefix, timestamp, folder_pattern],
    )?;
    Ok(())
}

fn relocate_folder(
    connection: &mut Connection,
    notes_path: &std::path::Path,
    folder: &Folder,
    name: &str,
    parent_id: Option<String>,
) -> Result<Folder, AppError> {
    let prefix = folder_prefix(connection, parent_id.as_deref())?;
    let new_relative = join_relative(&prefix, &folder_directory_name(name, &folder.id));
    let old_path = safe_join(notes_path, &folder.relative_path)?;
    let new_path = safe_join(notes_path, &new_relative)?;
    if old_path != new_path {
        fs::create_dir_all(new_path.parent().ok_or(AppError::InvalidPath)?)
            .map_err(|_| AppError::WriteFailed)?;
        fs::rename(&old_path, &new_path).map_err(|_| AppError::WriteFailed)?;
    }
    let timestamp = now();
    let transaction = connection.transaction()?;
    let result = transaction
        .execute(
            "UPDATE folders SET name = ?1, parent_id = ?2, relative_path = ?3, updated_at = ?4 WHERE id = ?5",
            params![name, parent_id, new_relative, timestamp, folder.id],
        )
        .and_then(|_| update_descendant_paths(&transaction, &folder.relative_path, &new_relative, &timestamp))
        .and_then(|_| transaction.commit());
    if result.is_err() {
        if old_path != new_path {
            let _ = fs::rename(new_path, old_path);
        }
        return Err(AppError::DatabaseFailed);
    }
    get_folder(connection, &folder.id)
}

#[tauri::command]
pub fn rename_folder(
    id: String,
    name: String,
    state: State<'_, AppState>,
) -> Result<Folder, AppError> {
    let mut connection = database::open(&state.database_path)?;
    let folder = get_folder(&connection, &id)?;
    let name = valid_title(&name);
    folder_name_available(&connection, folder.parent_id.as_deref(), &name, Some(&id))?;
    let parent_id = folder.parent_id.clone();
    relocate_folder(
        &mut connection,
        &state.notes_path,
        &folder,
        &name,
        parent_id,
    )
}

#[tauri::command]
pub fn move_folder(
    id: String,
    parent_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Folder, AppError> {
    let mut connection = database::open(&state.database_path)?;
    let folder = get_folder(&connection, &id)?;
    if parent_id.as_deref() == Some(&id) {
        return Err(AppError::FolderCycle);
    }
    let mut cursor = parent_id.clone();
    while let Some(candidate) = cursor {
        if candidate == id {
            return Err(AppError::FolderCycle);
        }
        cursor = get_folder(&connection, &candidate)?.parent_id;
    }
    folder_name_available(&connection, parent_id.as_deref(), &folder.name, Some(&id))?;
    let folder_name = folder.name.clone();
    relocate_folder(
        &mut connection,
        &state.notes_path,
        &folder,
        &folder_name,
        parent_id,
    )
}

#[tauri::command]
pub fn get_setting(key: String, state: State<'_, AppState>) -> Result<Option<Value>, AppError> {
    let connection = database::open(&state.database_path)?;
    let raw: Option<String> = connection
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            [&key],
            |row| row.get(0),
        )
        .optional()?;
    raw.map(|value| serde_json::from_str(&value).map_err(|_| AppError::DatabaseFailed))
        .transpose()
}

#[tauri::command]
pub fn set_setting(key: String, value: Value, state: State<'_, AppState>) -> Result<(), AppError> {
    let connection = database::open(&state.database_path)?;
    let value = serde_json::to_string(&value).map_err(|_| AppError::DatabaseFailed)?;
    connection.execute(
        "INSERT INTO app_settings(key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value, now()],
    )?;
    Ok(())
}

#[cfg(test)]
mod attachment_tests {
    use super::*;

    #[test]
    fn detects_supported_images_from_their_bytes() {
        assert_eq!(
            image_format(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]),
            Some(("png", "image/png"))
        );
        assert_eq!(
            image_format(&[0xff, 0xd8, 0xff, 0x00]),
            Some(("jpg", "image/jpeg"))
        );
        assert_eq!(image_format(b"not-an-image"), None);
    }

    #[test]
    fn only_accepts_stable_asset_paths() {
        let valid = "/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7/image.png";
        assert_eq!(
            validated_image_path(valid).expect("valid attachment path"),
            valid.trim_start_matches('/')
        );
        assert!(validated_image_path("/assets/../../secret.png").is_err());
        assert!(validated_image_path("/notes/image.png").is_err());
    }
}
