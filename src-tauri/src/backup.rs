//! Copias de seguridad en ZIP: contienen los archivos de la bóveda y el índice.

use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
};

use chrono::Local;
use serde::Serialize;
use uuid::Uuid;
use walkdir::WalkDir;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use crate::{errors::AppError, state::AppState};

const KEPT_AUTOMATIC: usize = 10;
const AUTOMATIC_PREFIX: &str = "diamnote-auto-";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub file_name: String,
    pub size: u64,
    pub created_at: String,
}

pub fn default_directory(state: &AppState) -> PathBuf {
    state.data_root.join("backups")
}

fn info(path: &Path) -> Option<BackupInfo> {
    let metadata = fs::metadata(path).ok()?;
    Some(BackupInfo {
        file_name: path.file_name()?.to_string_lossy().into_owned(),
        size: metadata.len(),
        created_at: chrono::DateTime::<chrono::Utc>::from(metadata.modified().ok()?)
            .to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
    })
}

fn backups_in(directory: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = fs::read_dir(directory)
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            name.starts_with("diamnote-") && name.ends_with(".zip")
        })
        .collect();
    files.sort_by_key(|path| {
        std::cmp::Reverse(fs::metadata(path).and_then(|data| data.modified()).ok())
    });
    files
}

pub fn list(directory: &Path) -> Vec<BackupInfo> {
    backups_in(directory)
        .iter()
        .filter_map(|path| info(path))
        .collect()
}

fn write_archive(state: &AppState, temporary: &Path) -> Result<(), AppError> {
    let snapshot = std::env::temp_dir().join(format!("diamnote-{}.db", Uuid::new_v4()));
    state
        .connect()?
        .execute("VACUUM INTO ?1", [snapshot.to_string_lossy()])?;
    let result = (|| -> io::Result<()> {
        let mut archive = ZipWriter::new(io::BufWriter::new(File::create(temporary)?));
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Deflated)
            .large_file(true);
        for entry in WalkDir::new(&state.vault_path) {
            let entry = entry.map_err(io::Error::other)?;
            let relative = entry
                .path()
                .strip_prefix(&state.vault_path)
                .map_err(io::Error::other)?;
            let name = relative.to_string_lossy().replace('\\', "/");
            let file_name = entry.file_name().to_string_lossy();
            if name.is_empty()
                || name.starts_with(".diamnote/diamnote.db")
                || file_name.ends_with(".tmp")
                || file_name.ends_with(".bak")
            {
                continue;
            }
            if entry.file_type().is_dir() {
                archive.add_directory(name, options)?;
            } else if entry.file_type().is_file() {
                archive.start_file(name, options)?;
                io::copy(&mut File::open(entry.path())?, &mut archive)?;
            }
        }
        archive.start_file(".diamnote/diamnote.db", options)?;
        io::copy(&mut File::open(&snapshot)?, &mut archive)?;
        archive
            .finish()?
            .into_inner()
            .map_err(io::Error::other)?
            .sync_all()
    })();
    let _ = fs::remove_file(snapshot);
    result.map_err(|_| AppError::BackupFailed)
}

pub fn create(state: &AppState, directory: &Path, automatic: bool) -> Result<BackupInfo, AppError> {
    let _guard = state.writing();
    create_locked(state, directory, automatic)
}

fn create_locked(
    state: &AppState,
    directory: &Path,
    automatic: bool,
) -> Result<BackupInfo, AppError> {
    fs::create_dir_all(directory).map_err(|_| AppError::BackupFailed)?;
    let prefix = if automatic {
        AUTOMATIC_PREFIX
    } else {
        "diamnote-"
    };
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S");
    let mut path = directory.join(format!("{prefix}{stamp}.zip"));
    if path.exists() {
        path = directory.join(format!(
            "{prefix}{stamp}-{}.zip",
            &Uuid::new_v4().to_string()[..8]
        ));
    }
    let temporary = path.with_extension("parcial");
    let result = write_archive(state, &temporary)
        .and_then(|()| fs::rename(&temporary, &path).map_err(|_| AppError::BackupFailed));
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result?;
    info(&path).ok_or(AppError::BackupFailed)
}

/// Una copia automática al día; conserva las más recientes. Las manuales no se tocan.
pub fn daily(state: &AppState, directory: &Path) -> Result<Option<BackupInfo>, AppError> {
    let automatic: Vec<PathBuf> = backups_in(directory)
        .into_iter()
        .filter(|path| {
            path.file_name()
                .is_some_and(|name| name.to_string_lossy().starts_with(AUTOMATIC_PREFIX))
        })
        .collect();
    let today = format!("{AUTOMATIC_PREFIX}{}", Local::now().format("%Y-%m-%d"));
    if automatic.iter().any(|path| {
        path.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .starts_with(&today)
    }) {
        return Ok(None);
    }
    let created = create(state, directory, true)?;
    for old in automatic.iter().skip(KEPT_AUTOMATIC - 1) {
        let _ = fs::remove_file(old);
    }
    Ok(Some(created))
}

fn extract(archive_path: &Path, target: &Path) -> Result<(), AppError> {
    let file = File::open(archive_path).map_err(|_| AppError::InvalidBackup)?;
    let mut archive =
        ZipArchive::new(io::BufReader::new(file)).map_err(|_| AppError::InvalidBackup)?;
    let has_database = archive.index_for_name(".diamnote/diamnote.db").is_some();
    let has_notes = archive
        .file_names()
        .any(|name| name.is_ok_and(|name| name.starts_with("notes/")));
    if !has_database || !has_notes {
        return Err(AppError::InvalidBackup);
    }
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|_| AppError::InvalidBackup)?;
        // `enclosed_name` rechaza rutas que intentan salir de la carpeta.
        let relative = entry.enclosed_name().ok_or(AppError::InvalidBackup)?;
        let path = target.join(relative);
        if entry.is_dir() {
            fs::create_dir_all(&path).map_err(|_| AppError::WriteFailed)?;
            continue;
        }
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|_| AppError::WriteFailed)?;
        }
        let mut output = File::create(&path).map_err(|_| AppError::WriteFailed)?;
        io::copy(&mut entry, &mut output).map_err(|_| AppError::InvalidBackup)?;
    }
    Ok(())
}

/// Reemplaza la bóveda por una copia. Antes guarda otra copia del estado actual.
pub fn restore(
    state: &AppState,
    archive_path: &Path,
    safety_directory: &Path,
) -> Result<BackupInfo, AppError> {
    let _guard = state.writing();
    let incoming = state
        .data_root
        .join(format!("vault-restaurada-{}", Uuid::new_v4()));
    let previous = state
        .data_root
        .join(format!("vault-anterior-{}", Uuid::new_v4()));
    if let Err(error) = extract(archive_path, &incoming) {
        let _ = fs::remove_dir_all(&incoming);
        return Err(error);
    }
    let safety = create_locked(state, safety_directory, false).inspect_err(|_| {
        let _ = fs::remove_dir_all(&incoming);
    })?;
    if fs::rename(&state.vault_path, &previous).is_err() {
        let _ = fs::remove_dir_all(&incoming);
        return Err(AppError::WriteFailed);
    }
    let result = fs::rename(&incoming, &state.vault_path)
        .map_err(|_| AppError::WriteFailed)
        .and_then(|()| state.prepare())
        .and_then(|_| {
            // La copia de SQLite puede renumerar filas: se rehace el índice de búsqueda.
            state.connect()?.execute_batch(
                "INSERT INTO notes_fts(notes_fts) VALUES ('rebuild'); INSERT INTO attachments_fts(attachments_fts) VALUES ('rebuild');",
            )?;
            Ok(())
        });
    if let Err(error) = result {
        let _ = fs::rename(&state.vault_path, &incoming);
        let _ = fs::rename(&previous, &state.vault_path);
        let _ = fs::remove_dir_all(&incoming);
        return Err(error);
    }
    let _ = fs::remove_dir_all(previous);
    Ok(safety)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{models::CreateNoteInput, notes, state::test_state};
    use std::io::Write;

    fn make(state: &AppState, title: &str) -> String {
        notes::create(
            state,
            CreateNoteInput {
                title: Some(title.into()),
                content: Some(format!("contenido de {title}")),
                ..Default::default()
            },
        )
        .expect("note")
        .id
    }

    #[test]
    fn a_backup_brings_everything_back_and_keeps_the_current_state_too() {
        let (_directory, state) = test_state();
        let directory = default_directory(&state);
        let first = make(&state, "Primera");
        crate::attachments::save(&state, "note", &first, "a.txt", b"adjunto").expect("file");
        let backup = create(&state, &directory, false).expect("backup");
        notes::trash(&state, &first).expect("trash");
        notes::delete_permanently(&state, &first).expect("delete");
        make(&state, "Segunda");

        let safety =
            restore(&state, &directory.join(&backup.file_name), &directory).expect("restore");
        let titles: Vec<_> = notes::list(&state, None)
            .expect("list")
            .into_iter()
            .map(|note| note.title)
            .collect();
        assert_eq!(titles, ["Primera"]);
        assert_eq!(notes::search(&state, "adjunto").expect("search").len(), 1);
        assert_eq!(notes::search(&state, "primera").expect("search").len(), 1);

        restore(&state, &directory.join(&safety.file_name), &directory).expect("undo");
        assert_eq!(notes::list(&state, None).expect("list")[0].title, "Segunda");
        let leftovers = fs::read_dir(&state.data_root)
            .expect("root")
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().starts_with("vault-"))
            .count();
        assert_eq!(leftovers, 0);
    }

    #[test]
    fn automatic_backups_run_once_a_day() {
        let (_directory, state) = test_state();
        let directory = default_directory(&state);
        assert!(daily(&state, &directory).expect("first").is_some());
        assert!(daily(&state, &directory).expect("second").is_none());
        assert_eq!(list(&directory).len(), 1);
    }

    #[test]
    fn foreign_and_malicious_archives_change_nothing() {
        let (_directory, state) = test_state();
        make(&state, "Intacta");
        let directory = default_directory(&state);
        fs::create_dir_all(&directory).expect("directory");
        let path = directory.join("malo.zip");
        for names in [
            vec!["foto.txt"],
            vec!["notes/a.md", ".diamnote/diamnote.db", "../../escape.txt"],
        ] {
            let mut archive = ZipWriter::new(File::create(&path).expect("zip"));
            for name in names {
                archive
                    .start_file(name, SimpleFileOptions::default())
                    .expect("entry");
                archive.write_all(b"x").expect("content");
            }
            archive.finish().expect("finish");
            assert!(restore(&state, &path, &directory).is_err());
        }
        assert_eq!(notes::list(&state, None).expect("list")[0].title, "Intacta");
        assert!(!state.data_root.join("escape.txt").exists());
    }
}
