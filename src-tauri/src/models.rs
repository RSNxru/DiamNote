use rusqlite::{Result as SqlResult, Row};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub title: String,
    pub relative_path: String,
    pub folder_id: Option<String>,
    pub content: String,
    pub excerpt: Option<String>,
    pub is_favorite: bool,
    pub is_deleted: bool,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub content_hash: String,
    pub tags: Vec<String>,
}

impl Note {
    pub fn from_row(row: &Row<'_>) -> SqlResult<Self> {
        Ok(Self {
            id: row.get("id")?,
            title: row.get("title")?,
            relative_path: row.get("relative_path")?,
            folder_id: row.get("folder_id")?,
            content: row.get("content")?,
            excerpt: row.get("excerpt")?,
            is_favorite: row.get("is_favorite")?,
            is_deleted: row.get("is_deleted")?,
            created_at: row.get("created_at")?,
            updated_at: row.get("updated_at")?,
            deleted_at: row.get("deleted_at")?,
            content_hash: row.get("content_hash")?,
            tags: row
                .get::<_, Option<String>>("tags")?
                .map(|value| value.split('\u{1f}').map(str::to_owned).collect())
                .unwrap_or_default(),
        })
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub relative_path: String,
    pub created_at: String,
    pub updated_at: String,
}

impl Folder {
    pub fn from_row(row: &Row<'_>) -> SqlResult<Self> {
        Ok(Self {
            id: row.get("id")?,
            name: row.get("name")?,
            parent_id: row.get("parent_id")?,
            relative_path: row.get("relative_path")?,
            created_at: row.get("created_at")?,
            updated_at: row.get("updated_at")?,
        })
    }
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteInput {
    pub title: Option<String>,
    pub folder_id: Option<String>,
    pub content: Option<String>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNoteInput {
    pub title: String,
    pub content: String,
    pub expected_updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteLink {
    pub source_id: String,
    pub target: String,
    pub target_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub id: String,
    pub owner_id: String,
    pub owner_kind: String,
    pub file_name: String,
    /// Referencia estable para el Markdown: `/assets/<dueño>/<archivo>`.
    pub path: String,
    pub mime_type: String,
    pub size: i64,
    pub has_text: bool,
    pub created_at: String,
}

impl Attachment {
    pub fn from_row(row: &Row<'_>) -> SqlResult<Self> {
        Ok(Self {
            id: row.get("id")?,
            owner_id: row.get("owner_id")?,
            owner_kind: row.get("owner_kind")?,
            file_name: row.get("file_name")?,
            path: format!("/{}", row.get::<_, String>("relative_path")?),
            mime_type: row.get("mime_type")?,
            size: row.get("size")?,
            has_text: row.get("has_text")?,
            created_at: row.get("created_at")?,
        })
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub kind: &'static str,
    pub id: String,
    pub title: String,
    pub snippet: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateFolderInput {
    pub name: String,
    pub parent_id: Option<String>,
}
