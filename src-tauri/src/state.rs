use std::{
    fs,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};

use rusqlite::Connection;

use crate::{database, errors::AppError};

pub struct AppState {
    pub data_root: PathBuf,
    pub database_path: PathBuf,
    pub vault_path: PathBuf,
    pub notes_path: PathBuf,
    pub trash_path: PathBuf,
    pub assets_path: PathBuf,
    pub courses_path: PathBuf,
    /// La base estaba dañada al abrir y se rehízo.
    pub recovered: bool,
    write_lock: Mutex<()>,
}

impl AppState {
    pub fn open(data_root: &Path) -> Result<Self, AppError> {
        let vault_path = data_root.join("vault");
        let mut state = Self {
            data_root: data_root.to_path_buf(),
            database_path: vault_path.join(".diamnote").join("diamnote.db"),
            notes_path: vault_path.join("notes"),
            trash_path: vault_path.join("trash"),
            assets_path: vault_path.join("assets"),
            courses_path: vault_path.join("courses"),
            vault_path,
            recovered: false,
            write_lock: Mutex::new(()),
        };
        state.recovered = state.prepare()?;
        Ok(state)
    }

    pub fn prepare(&self) -> Result<bool, AppError> {
        for path in [
            &self.notes_path,
            &self.trash_path,
            &self.assets_path,
            &self.courses_path,
            &self.vault_path.join(".diamnote"),
        ] {
            fs::create_dir_all(path).map_err(|_| AppError::InitializationFailed)?;
        }
        database::open_or_recover(&self.database_path)
    }

    pub fn connect(&self) -> Result<Connection, AppError> {
        database::open(&self.database_path)
    }

    /// Una sola operación de escritura a la vez: archivo y base cambian juntos.
    pub fn writing(&self) -> MutexGuard<'_, ()> {
        self.write_lock
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

#[cfg(test)]
pub fn test_state() -> (tempfile::TempDir, AppState) {
    let directory = tempfile::tempdir().expect("temporary directory");
    let state = AppState::open(directory.path()).expect("state");
    (directory, state)
}
