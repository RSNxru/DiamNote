//! Preferencias y posiciones del mapa guardadas en SQLite.

use std::path::PathBuf;

use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{backup, errors::AppError, notes::now, state::AppState};

pub const BACKUP_DIRECTORY: &str = "backupDirectory";

pub fn get(state: &AppState, key: &str) -> Result<Option<Value>, AppError> {
    let raw: Option<String> = state
        .connect()?
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            [key],
            |row| row.get(0),
        )
        .optional()?;
    raw.map(|value| serde_json::from_str(&value).map_err(|_| AppError::DatabaseFailed))
        .transpose()
}

pub fn set(state: &AppState, key: &str, value: &Value) -> Result<(), AppError> {
    let _guard = state.writing();
    state.connect()?.execute(
        "INSERT INTO app_settings(key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, value.to_string(), now()],
    )?;
    Ok(())
}

/// Carpeta elegida para las copias, o la predeterminada.
pub fn backup_directory(state: &AppState) -> Result<PathBuf, AppError> {
    Ok(get(state, BACKUP_DIRECTORY)?
        .and_then(|value| value.as_str().map(PathBuf::from))
        .unwrap_or_else(|| backup::default_directory(state)))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphPosition {
    pub node_id: String,
    pub x: f64,
    pub y: f64,
}

pub fn positions(state: &AppState) -> Result<Vec<GraphPosition>, AppError> {
    let connection = state.connect()?;
    let mut statement = connection.prepare("SELECT node_id, x, y FROM graph_positions")?;
    let rows = statement
        .query_map([], |row| {
            Ok(GraphPosition {
                node_id: row.get(0)?,
                x: row.get(1)?,
                y: row.get(2)?,
            })
        })?
        .collect::<Result<_, _>>()?;
    Ok(rows)
}

/// Reemplaza todas las posiciones; una lista vacía reordena el mapa desde cero.
pub fn save_positions(state: &AppState, positions: &[GraphPosition]) -> Result<(), AppError> {
    let _guard = state.writing();
    let mut connection = state.connect()?;
    let transaction = connection.transaction()?;
    transaction.execute("DELETE FROM graph_positions", [])?;
    for position in positions
        .iter()
        .filter(|position| position.x.is_finite() && position.y.is_finite())
    {
        transaction.execute(
            "INSERT OR REPLACE INTO graph_positions(node_id, x, y, updated_at) VALUES (?1, ?2, ?3, ?4)",
            params![position.node_id, position.x, position.y, now()],
        )?;
    }
    transaction.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::test_state;
    use serde_json::json;

    #[test]
    fn keeps_preferences_and_map_positions() {
        let (_directory, state) = test_state();
        assert_eq!(get(&state, "theme").expect("missing"), None);
        set(&state, "theme", &json!("dark")).expect("set");
        set(&state, "theme", &json!("light")).expect("replace");
        assert_eq!(get(&state, "theme").expect("get"), Some(json!("light")));

        let position = |id: &str, x: f64| GraphPosition {
            node_id: id.into(),
            x,
            y: 1.0,
        };
        save_positions(&state, &[position("a", 1.0), position("b", f64::NAN)]).expect("save");
        assert_eq!(positions(&state).expect("positions").len(), 1);
        save_positions(&state, &[]).expect("clear");
        assert!(positions(&state).expect("positions").is_empty());
    }
}
