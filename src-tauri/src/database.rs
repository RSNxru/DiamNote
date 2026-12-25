use std::{fs, path::Path, time::Duration};

use rusqlite::{params, Connection, OptionalExtension};

use crate::{errors::AppError, markdown, notes};

const INITIAL_MIGRATION: &str = include_str!("../migrations/001_initial.sql");
const KNOWLEDGE_MIGRATION: &str = include_str!("../migrations/002_knowledge.sql");

pub fn open(path: &Path) -> Result<Connection, AppError> {
    let mut connection = Connection::open(path).map_err(|_| AppError::InitializationFailed)?;
    connection
        .busy_timeout(Duration::from_secs(8))
        .map_err(|_| AppError::InitializationFailed)?;
    connection
        .execute_batch(
            "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;",
        )
        .map_err(|_| AppError::InitializationFailed)?;
    migrate(&mut connection)?;
    Ok(connection)
}

/// Abre la base al iniciar. Si está dañada la aparta (nunca la borra) y crea una
/// nueva, que después se rellena desde los archivos Markdown.
pub fn open_or_recover(path: &Path) -> Result<bool, AppError> {
    let healthy = open(path).and_then(|connection| {
        let result: String = connection.query_row("PRAGMA quick_check(1)", [], |row| row.get(0))?;
        if result == "ok" {
            Ok(())
        } else {
            Err(AppError::DatabaseFailed)
        }
    });
    if healthy.is_ok() {
        return Ok(false);
    }
    let stamp = chrono::Utc::now().format("%Y%m%d%H%M%S");
    for suffix in ["", "-wal", "-shm"] {
        let source = path.with_file_name(format!("diamnote.db{suffix}"));
        if source.exists() {
            let target = path.with_file_name(format!("diamnote.db.danada-{stamp}{suffix}"));
            fs::rename(source, target).map_err(|_| AppError::InitializationFailed)?;
        }
    }
    open(path)?;
    Ok(true)
}

fn version(connection: &Connection) -> Result<i64, AppError> {
    let exists: Option<i64> = connection
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if exists.is_none() {
        return Ok(0);
    }
    Ok(connection.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
        [],
        |row| row.get(0),
    )?)
}

pub fn migrate(connection: &mut Connection) -> Result<(), AppError> {
    if version(connection)? >= 2 {
        return Ok(());
    }
    let transaction =
        connection.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    // Otra conexión pudo migrar mientras se esperaba el bloqueo.
    let current = version(&transaction)?;
    if current < 1 {
        transaction
            .execute_batch(INITIAL_MIGRATION)
            .map_err(|_| AppError::InitializationFailed)?;
    }
    if current < 2 {
        transaction
            .execute_batch(KNOWLEDGE_MIGRATION)
            .map_err(|_| AppError::InitializationFailed)?;
        reindex_knowledge(&transaction)?;
    }
    transaction
        .commit()
        .map_err(|_| AppError::InitializationFailed)
}

/// Recalcula enlaces y etiquetas en línea de todas las notas.
pub fn reindex_knowledge(connection: &Connection) -> Result<(), AppError> {
    let mut statement = connection.prepare("SELECT id, content FROM notes")?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    for (id, content) in rows {
        index_knowledge(connection, &id, &content)?;
    }
    Ok(())
}

pub fn index_knowledge(connection: &Connection, id: &str, content: &str) -> Result<(), AppError> {
    connection.execute("DELETE FROM links WHERE source_id = ?1", [id])?;
    for link in markdown::extract_links(content) {
        connection.execute(
            "INSERT OR IGNORE INTO links(source_id, target, target_key, base_key) VALUES (?1, ?2, ?3, ?4)",
            params![
                id,
                link.target,
                notes::normalized_title(&link.target),
                notes::normalized_title(link.base())
            ],
        )?;
    }
    connection.execute(
        "DELETE FROM note_tags WHERE note_id = ?1 AND inline = 1",
        [id],
    )?;
    for tag in markdown::extract_tags(content) {
        attach_tag(connection, id, &tag, true)?;
    }
    remove_orphan_tags(connection)
}

pub fn attach_tag(
    connection: &Connection,
    note_id: &str,
    name: &str,
    inline: bool,
) -> Result<(), AppError> {
    let key = name.to_lowercase();
    connection.execute(
        "INSERT OR IGNORE INTO tags(id, name, normalized_name, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![uuid::Uuid::new_v4().to_string(), name, key, notes::now()],
    )?;
    connection.execute(
        "INSERT OR IGNORE INTO note_tags(note_id, tag_id, inline) SELECT ?1, id, ?2 FROM tags WHERE normalized_name = ?3",
        params![note_id, inline, key],
    )?;
    Ok(())
}

pub fn remove_orphan_tags(connection: &Connection) -> Result<(), AppError> {
    connection.execute(
        "DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM note_tags WHERE tag_id = tags.id)",
        [],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migration_is_repeatable_and_reaches_the_latest_version() {
        let mut connection = Connection::open_in_memory().expect("in-memory database");
        migrate(&mut connection).expect("first migration");
        migrate(&mut connection).expect("repeat migration");
        assert_eq!(version(&connection).expect("version"), 2);
    }

    #[test]
    fn version_one_databases_keep_their_notes_and_gain_links_and_search() {
        let mut connection = Connection::open_in_memory().expect("in-memory database");
        connection
            .execute_batch(INITIAL_MIGRATION)
            .expect("version one");
        connection
            .execute(
                "INSERT INTO notes(id, title, normalized_title, relative_path, content, created_at, updated_at, content_hash) VALUES ('a', 'Uno', 'uno', 'uno.md', 'Ver [[Dos]] #redes canción', '', '', '')",
                [],
            )
            .expect("note from 1.2");
        migrate(&mut connection).expect("upgrade");

        let target: String = connection
            .query_row("SELECT target FROM links", [], |row| row.get(0))
            .expect("link");
        let tag: String = connection
            .query_row("SELECT name FROM tags", [], |row| row.get(0))
            .expect("tag");
        let hits: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM notes_fts WHERE notes_fts MATCH 'cancion'",
                [],
                |row| row.get(0),
            )
            .expect("search");
        assert_eq!((target.as_str(), tag.as_str(), hits), ("Dos", "redes", 1));
    }

    #[test]
    fn damaged_databases_are_set_aside_instead_of_deleted() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("diamnote.db");
        fs::write(&path, "esto no es una base de datos sqlite").expect("damaged file");
        assert!(open_or_recover(&path).expect("recovery"));
        assert!(!open_or_recover(&path).expect("healthy"));
        let kept = fs::read_dir(directory.path())
            .expect("directory")
            .filter_map(Result::ok)
            .any(|entry| entry.file_name().to_string_lossy().contains("danada"));
        assert!(kept);
    }
}
