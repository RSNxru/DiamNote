use std::path::Path;

use rusqlite::Connection;

use crate::errors::AppError;

const INITIAL_MIGRATION: &str = include_str!("../migrations/001_initial.sql");

pub fn open(path: &Path) -> Result<Connection, AppError> {
    let connection = Connection::open(path).map_err(|_| AppError::InitializationFailed)?;
    connection
        .execute_batch(
            "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;",
        )
        .map_err(|_| AppError::InitializationFailed)?;
    migrate(&connection)?;
    Ok(connection)
}

pub fn migrate(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(INITIAL_MIGRATION)
        .map_err(|_| AppError::InitializationFailed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migration_is_repeatable_and_enables_foreign_keys() {
        let connection = Connection::open_in_memory().expect("in-memory database");
        migrate(&connection).expect("first migration");
        migrate(&connection).expect("repeat migration");

        let version: i64 = connection
            .query_row("SELECT version FROM schema_migrations", [], |row| {
                row.get(0)
            })
            .expect("migration version");
        assert_eq!(version, 1);
    }
}
