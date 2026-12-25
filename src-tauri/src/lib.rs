mod ai;
mod attachments;
mod backup;
mod commands;
mod courses;
mod database;
mod errors;
mod filesystem;
mod folders;
mod markdown;
mod models;
mod notes;
mod settings;
mod state;
mod vault;

use std::{path::PathBuf, thread, time::Duration};

use tauri::Manager;

use state::AppState;

const DATA_DIRECTORY: &str = "DIAMNOTE_DATA_DIR";

/// Las compilaciones de desarrollo usan otra carpeta para no tocar las notas reales.
fn data_root(app: &tauri::App) -> tauri::Result<PathBuf> {
    if let Some(path) = std::env::var_os(DATA_DIRECTORY).filter(|path| !path.is_empty()) {
        return Ok(PathBuf::from(path));
    }
    let root = app.path().app_data_dir()?;
    Ok(if cfg!(debug_assertions) {
        root.with_file_name("com.diamnote.app-dev")
    } else {
        root
    })
}

fn daily_backups(app: tauri::AppHandle) {
    thread::spawn(move || loop {
        let state = app.state::<AppState>();
        let has_notes = notes::list(&state, None).is_ok_and(|notes| !notes.is_empty());
        if has_notes {
            if let Ok(directory) = settings::backup_directory(&state) {
                let _ = backup::daily(&state, &directory);
            }
        }
        thread::sleep(Duration::from_secs(3600));
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    // Dos ventanas sobre la misma bóveda podrían pisarse los cambios.
    if !cfg!(debug_assertions) && std::env::var_os(DATA_DIRECTORY).is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("vault", |context, request, responder| {
            let app = context.app_handle().clone();
            thread::spawn(move || {
                responder.respond(attachments::serve(&app.state::<AppState>(), &request));
            });
        })
        .setup(|app| {
            app.manage(AppState::open(&data_root(app)?)?);
            app.manage(ai::Running::default());
            daily_backups(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::initialize_app,
            commands::list_notes,
            commands::get_note_by_id,
            commands::create_note,
            commands::update_note,
            commands::set_note_tags,
            commands::move_note,
            commands::set_note_favorite,
            commands::move_note_to_trash,
            commands::restore_note,
            commands::delete_note_permanently,
            commands::list_links,
            commands::search,
            commands::list_folders,
            commands::create_folder,
            commands::rename_folder,
            commands::move_folder,
            commands::delete_folder,
            commands::list_courses,
            commands::create_course,
            commands::update_course,
            commands::delete_course,
            commands::list_attachments,
            commands::save_attachment,
            commands::set_attachment_text,
            commands::delete_attachment,
            commands::open_attachment,
            commands::reveal_attachment,
            commands::reveal_vault,
            commands::open_external,
            commands::sync_vault,
            commands::import_folder,
            commands::list_backups,
            commands::create_backup,
            commands::choose_backup_folder,
            commands::restore_backup,
            commands::has_ai_key,
            commands::set_ai_key,
            commands::delete_ai_key,
            commands::test_ai_key,
            commands::ask_ai,
            commands::cancel_ai,
            commands::get_setting,
            commands::set_setting,
            commands::list_graph_positions,
            commands::save_graph_positions,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Diamnote");
}
