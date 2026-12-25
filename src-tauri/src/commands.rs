//! Puente con la interfaz. Cada comando solo valida y delega en su módulo.

use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;
use tauri::{
    ipc::{Channel, InvokeBody, Request},
    AppHandle, State,
};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

use crate::{
    ai::{self, AiEvent, AskInput, Running},
    attachments,
    backup::{self, BackupInfo},
    courses::{self, Course},
    errors::AppError,
    folders,
    models::{
        Attachment, CreateFolderInput, CreateNoteInput, Folder, Note, NoteLink, SearchHit,
        UpdateNoteInput,
    },
    notes,
    settings::{self, GraphPosition},
    state::AppState,
    vault::{self, ImportReport, SyncReport},
};

type Shared<'a> = State<'a, AppState>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    vault_path: String,
    recovered: bool,
    sync: SyncReport,
}

#[tauri::command(async)]
pub fn initialize_app(state: Shared<'_>) -> Result<StorageInfo, AppError> {
    Ok(StorageInfo {
        vault_path: state.vault_path.to_string_lossy().into_owned(),
        recovered: state.recovered,
        sync: vault::sync(&state)?,
    })
}

// --- Notas ---

#[tauri::command(async)]
pub fn list_notes(filter: Option<String>, state: Shared<'_>) -> Result<Vec<Note>, AppError> {
    notes::list(&state, filter.as_deref())
}

#[tauri::command(async)]
pub fn get_note_by_id(note_id: String, state: Shared<'_>) -> Result<Note, AppError> {
    notes::get(&state.connect()?, &note_id)
}

#[tauri::command(async)]
pub fn create_note(input: CreateNoteInput, state: Shared<'_>) -> Result<Note, AppError> {
    notes::create(&state, input)
}

#[tauri::command(async)]
pub fn update_note(
    note_id: String,
    input: UpdateNoteInput,
    state: Shared<'_>,
) -> Result<Note, AppError> {
    notes::update(&state, &note_id, &input)
}

#[tauri::command(async)]
pub fn set_note_tags(
    note_id: String,
    tags: Vec<String>,
    state: Shared<'_>,
) -> Result<Note, AppError> {
    notes::set_tags(&state, &note_id, &tags)
}

#[tauri::command(async)]
pub fn move_note(
    note_id: String,
    folder_id: Option<String>,
    state: Shared<'_>,
) -> Result<Note, AppError> {
    notes::move_to_folder(&state, &note_id, folder_id)
}

#[tauri::command(async)]
pub fn set_note_favorite(
    note_id: String,
    is_favorite: bool,
    state: Shared<'_>,
) -> Result<Note, AppError> {
    notes::set_favorite(&state, &note_id, is_favorite)
}

#[tauri::command(async)]
pub fn move_note_to_trash(note_id: String, state: Shared<'_>) -> Result<(), AppError> {
    notes::trash(&state, &note_id)
}

#[tauri::command(async)]
pub fn restore_note(note_id: String, state: Shared<'_>) -> Result<(), AppError> {
    notes::restore(&state, &note_id)
}

#[tauri::command(async)]
pub fn delete_note_permanently(note_id: String, state: Shared<'_>) -> Result<(), AppError> {
    notes::delete_permanently(&state, &note_id)
}

#[tauri::command(async)]
pub fn list_links(state: Shared<'_>) -> Result<Vec<NoteLink>, AppError> {
    notes::links(&state)
}

#[tauri::command(async)]
pub fn search(query: String, state: Shared<'_>) -> Result<Vec<SearchHit>, AppError> {
    notes::search(&state, &query)
}

// --- Carpetas ---

#[tauri::command(async)]
pub fn list_folders(state: Shared<'_>) -> Result<Vec<Folder>, AppError> {
    folders::list(&state)
}

#[tauri::command(async)]
pub fn create_folder(input: CreateFolderInput, state: Shared<'_>) -> Result<Folder, AppError> {
    folders::create(&state, &input.name, input.parent_id)
}

#[tauri::command(async)]
pub fn rename_folder(
    folder_id: String,
    name: String,
    state: Shared<'_>,
) -> Result<Folder, AppError> {
    folders::rename(&state, &folder_id, &name)
}

#[tauri::command(async)]
pub fn move_folder(
    folder_id: String,
    parent_id: Option<String>,
    state: Shared<'_>,
) -> Result<Folder, AppError> {
    folders::move_to(&state, &folder_id, parent_id)
}

#[tauri::command(async)]
pub fn delete_folder(folder_id: String, state: Shared<'_>) -> Result<usize, AppError> {
    folders::delete(&state, &folder_id)
}

// --- Cursos ---

#[tauri::command(async)]
pub fn list_courses(state: Shared<'_>) -> Result<Vec<Course>, AppError> {
    courses::list(&state)
}

#[tauri::command(async)]
pub fn create_course(title: String, state: Shared<'_>) -> Result<Course, AppError> {
    courses::create(&state, &title)
}

#[tauri::command(async)]
pub fn update_course(course: Course, state: Shared<'_>) -> Result<Course, AppError> {
    courses::update(&state, course)
}

#[tauri::command(async)]
pub fn delete_course(course_id: String, state: Shared<'_>) -> Result<(), AppError> {
    courses::delete(&state, &course_id)
}

// --- Archivos adjuntos ---

#[tauri::command(async)]
pub fn list_attachments(state: Shared<'_>) -> Result<Vec<Attachment>, AppError> {
    attachments::list(&state)
}

/// Recibe los bytes tal cual, sin pasar por JSON, para no multiplicar la memoria.
#[tauri::command(async)]
pub fn save_attachment(request: Request<'_>, state: Shared<'_>) -> Result<Attachment, AppError> {
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|value| value.to_str().ok())
            .ok_or(AppError::InvalidPath)
    };
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(AppError::WriteFailed);
    };
    let file_name = percent_encoding::percent_decode_str(header("x-file-name")?)
        .decode_utf8()
        .map_err(|_| AppError::InvalidPath)?;
    attachments::save(
        &state,
        header("x-owner-kind")?,
        header("x-owner-id")?,
        &file_name,
        bytes,
    )
}

#[tauri::command(async)]
pub fn set_attachment_text(
    attachment_id: String,
    text: String,
    state: Shared<'_>,
) -> Result<(), AppError> {
    attachments::set_text(&state, &attachment_id, &text)
}

#[tauri::command(async)]
pub fn delete_attachment(attachment_id: String, state: Shared<'_>) -> Result<(), AppError> {
    attachments::delete(&state, &attachment_id)
}

/// Abre documentos conocidos con su programa; cualquier otro tipo solo se muestra en su carpeta.
#[tauri::command(async)]
pub fn open_attachment(path: String, app: AppHandle, state: Shared<'_>) -> Result<(), AppError> {
    let file = attachments::resolve(&state, &path)?;
    if !attachments::can_open(&file) {
        return reveal(&app, &file);
    }
    app.opener()
        .open_path(file.to_string_lossy(), None::<&str>)
        .map_err(|_| AppError::AttachmentNotFound)
}

#[tauri::command(async)]
pub fn reveal_attachment(path: String, app: AppHandle, state: Shared<'_>) -> Result<(), AppError> {
    reveal(&app, &attachments::resolve(&state, &path)?)
}

#[tauri::command(async)]
pub fn reveal_vault(app: AppHandle, state: Shared<'_>) -> Result<(), AppError> {
    reveal(&app, &state.notes_path)
}

fn reveal(app: &AppHandle, path: &Path) -> Result<(), AppError> {
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|_| AppError::AttachmentNotFound)
}

#[tauri::command(async)]
pub fn open_external(url: String, app: AppHandle) -> Result<(), AppError> {
    let allowed = ["https://", "http://", "mailto:"]
        .iter()
        .any(|scheme| url.to_ascii_lowercase().starts_with(scheme));
    if !allowed || url.chars().any(char::is_control) {
        return Err(AppError::InvalidPath);
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|_| AppError::InvalidPath)
}

// --- Importar, sincronizar y copias ---

fn pick_folder(app: &AppHandle, title: &str) -> Option<PathBuf> {
    app.dialog()
        .file()
        .set_title(title)
        .blocking_pick_folder()
        .and_then(|path| path.into_path().ok())
}

#[tauri::command(async)]
pub fn sync_vault(state: Shared<'_>) -> Result<SyncReport, AppError> {
    vault::sync(&state)
}

/// `None` significa que se cerró el selector sin elegir.
#[tauri::command(async)]
pub fn import_folder(app: AppHandle, state: Shared<'_>) -> Result<Option<ImportReport>, AppError> {
    pick_folder(&app, "Elige la carpeta con tus notas Markdown u Obsidian")
        .map(|folder| vault::import(&state, &folder))
        .transpose()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupOverview {
    directory: String,
    is_default: bool,
    backups: Vec<BackupInfo>,
}

fn backup_overview(state: &AppState) -> Result<BackupOverview, AppError> {
    let directory = settings::backup_directory(state)?;
    Ok(BackupOverview {
        backups: backup::list(&directory),
        is_default: directory == backup::default_directory(state),
        directory: directory.to_string_lossy().into_owned(),
    })
}

#[tauri::command(async)]
pub fn list_backups(state: Shared<'_>) -> Result<BackupOverview, AppError> {
    backup_overview(&state)
}

#[tauri::command(async)]
pub fn create_backup(state: Shared<'_>) -> Result<BackupInfo, AppError> {
    backup::create(&state, &settings::backup_directory(&state)?, false)
}

#[tauri::command(async)]
pub fn choose_backup_folder(
    use_default: bool,
    app: AppHandle,
    state: Shared<'_>,
) -> Result<BackupOverview, AppError> {
    if use_default {
        settings::set(&state, settings::BACKUP_DIRECTORY, &Value::Null)?;
    } else if let Some(folder) = pick_folder(&app, "Elige dónde guardar las copias de Diamnote") {
        // Dentro de la bóveda, cada copia incluiría a las anteriores.
        if folder.starts_with(&state.vault_path) {
            return Err(AppError::InvalidPath);
        }
        settings::set(
            &state,
            settings::BACKUP_DIRECTORY,
            &Value::String(folder.to_string_lossy().into_owned()),
        )?;
    }
    backup_overview(&state)
}

/// Restaura una copia de la lista o, sin nombre, una que se elige con el selector.
#[tauri::command(async)]
pub fn restore_backup(
    file_name: Option<String>,
    app: AppHandle,
    state: Shared<'_>,
) -> Result<bool, AppError> {
    let directory = settings::backup_directory(&state)?;
    let path = match file_name {
        Some(name) => {
            if !backup::list(&directory)
                .iter()
                .any(|backup| backup.file_name == name)
            {
                return Err(AppError::InvalidBackup);
            }
            directory.join(name)
        }
        None => {
            let picked = app
                .dialog()
                .file()
                .set_title("Elige una copia de Diamnote")
                .add_filter("Copia de Diamnote", &["zip"])
                .blocking_pick_file()
                .and_then(|path| path.into_path().ok());
            match picked {
                Some(path) => path,
                None => return Ok(false),
            }
        }
    };
    let chosen = settings::get(&state, settings::BACKUP_DIRECTORY)?.unwrap_or(Value::Null);
    backup::restore(&state, &path, &directory)?;
    settings::set(&state, settings::BACKUP_DIRECTORY, &chosen)?;
    vault::sync(&state)?;
    Ok(true)
}

// --- IA ---

#[tauri::command(async)]
pub fn has_ai_key() -> Result<bool, AppError> {
    ai::has_key()
}

#[tauri::command(async)]
pub fn set_ai_key(key: String) -> Result<(), AppError> {
    ai::set_key(&key)
}

#[tauri::command(async)]
pub fn delete_ai_key() -> Result<(), AppError> {
    ai::delete_key()
}

#[tauri::command]
pub async fn test_ai_key() -> Result<(), AppError> {
    ai::test_key(&ai::client()?).await
}

#[tauri::command]
pub async fn ask_ai(
    input: AskInput,
    on_event: Channel<AiEvent>,
    state: Shared<'_>,
    running: State<'_, Running>,
) -> Result<(), AppError> {
    let client = ai::client()?;
    let sources = ai::sources(&state, &input)?;
    let request = ai::build_request(&state, &input, &sources)?;
    let cancelled = running.start(&input.request_id);
    let result = ai::ask(&client, request, sources, cancelled, |event| {
        let _ = on_event.send(event);
    })
    .await;
    running.finish(&input.request_id);
    result
}

#[tauri::command]
pub fn cancel_ai(request_id: String, running: State<'_, Running>) {
    running.cancel(&request_id);
}

// --- Preferencias y mapa ---

#[tauri::command(async)]
pub fn get_setting(key: String, state: Shared<'_>) -> Result<Option<Value>, AppError> {
    settings::get(&state, &key)
}

#[tauri::command(async)]
pub fn set_setting(key: String, value: Value, state: Shared<'_>) -> Result<(), AppError> {
    // La carpeta de copias solo se cambia con el selector del sistema.
    if key == settings::BACKUP_DIRECTORY {
        return Err(AppError::InvalidPath);
    }
    settings::set(&state, &key, &value)
}

#[tauri::command(async)]
pub fn list_graph_positions(state: Shared<'_>) -> Result<Vec<GraphPosition>, AppError> {
    settings::positions(&state)
}

#[tauri::command(async)]
pub fn save_graph_positions(
    positions: Vec<GraphPosition>,
    state: Shared<'_>,
) -> Result<(), AppError> {
    settings::save_positions(&state, &positions)
}
