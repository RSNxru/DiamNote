mod commands;
mod database;
mod errors;
mod filesystem;
mod models;

use std::{fs, path::PathBuf};

use tauri::Manager;

pub struct AppState {
    database_path: PathBuf,
    vault_path: PathBuf,
    notes_path: PathBuf,
    trash_path: PathBuf,
    assets_path: PathBuf,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_root = app.path().app_data_dir()?;
            let vault_path = data_root.join("vault");
            let notes_path = vault_path.join("notes");
            let trash_path = vault_path.join("trash");
            let assets_path = vault_path.join("assets");
            let metadata_path = vault_path.join(".diamnote");
            for path in [&notes_path, &trash_path, &assets_path, &metadata_path] {
                fs::create_dir_all(path)?;
            }
            let database_path = metadata_path.join("diamnote.db");
            database::open(&database_path)?;
            app.manage(AppState {
                database_path,
                vault_path,
                notes_path,
                trash_path,
                assets_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::initialize_app,
            commands::list_notes,
            commands::get_note_by_id,
            commands::create_note,
            commands::update_note,
            commands::move_note,
            commands::set_note_favorite,
            commands::move_note_to_trash,
            commands::restore_note,
            commands::delete_note_permanently,
            commands::search_notes,
            commands::save_note_image,
            commands::read_note_image,
            commands::list_folders,
            commands::create_folder,
            commands::rename_folder,
            commands::move_folder,
            commands::get_setting,
            commands::set_setting,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Diamnote");
}
