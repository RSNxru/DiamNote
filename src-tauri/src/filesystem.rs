use std::{
    fs::{self, File},
    io::Write,
    path::{Component, Path, PathBuf},
};

use serde_yaml::{Mapping, Value};
use uuid::Uuid;

use crate::errors::AppError;

pub struct AtomicReplacement {
    target: PathBuf,
    backup: Option<PathBuf>,
}

impl AtomicReplacement {
    pub fn commit(self) -> Result<(), AppError> {
        if let Some(backup) = self.backup {
            if backup.exists() {
                fs::remove_file(backup).map_err(|_| AppError::WriteFailed)?;
            }
        }
        Ok(())
    }

    pub fn rollback(self) {
        let _ = fs::remove_file(&self.target);
        if let Some(backup) = self.backup {
            let _ = fs::rename(backup, self.target);
        }
    }
}

pub fn validate_relative_path(path: &Path) -> Result<(), AppError> {
    if path.as_os_str().is_empty()
        || path.is_absolute()
        || path.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err(AppError::InvalidPath);
    }
    Ok(())
}

pub fn safe_join(root: &Path, relative: &str) -> Result<PathBuf, AppError> {
    let relative = Path::new(relative);
    validate_relative_path(relative)?;
    Ok(root.join(relative))
}

pub fn slugify(value: &str, fallback: &str) -> String {
    let mut output = String::new();
    let mut previous_separator = false;
    for character in value.trim().to_lowercase().chars() {
        if character.is_alphanumeric() || character == '_' {
            output.push(character);
            previous_separator = false;
        } else if !previous_separator && !output.is_empty() {
            output.push('-');
            previous_separator = true;
        }
    }
    let output = output.trim_matches('-');
    if output.is_empty() || output == "." || output == ".." {
        fallback.to_owned()
    } else {
        output.chars().take(80).collect()
    }
}

pub fn note_file_name(title: &str, id: &str) -> String {
    let short_id: String = id.chars().take(8).collect();
    format!("{}-{short_id}.md", slugify(title, "sin-titulo"))
}

pub fn folder_directory_name(name: &str, id: &str) -> String {
    let short_id: String = id.chars().take(8).collect();
    format!("{}--{short_id}", slugify(name, "carpeta"))
}

pub fn markdown_document(
    existing: Option<&str>,
    id: &str,
    title: &str,
    created_at: &str,
    updated_at: &str,
    content: &str,
) -> Result<String, AppError> {
    let mut metadata = existing.and_then(parse_front_matter).unwrap_or_default();
    metadata.insert(Value::String("id".into()), Value::String(id.into()));
    metadata.insert(Value::String("title".into()), Value::String(title.into()));
    metadata.insert(
        Value::String("createdAt".into()),
        Value::String(created_at.into()),
    );
    metadata.insert(
        Value::String("updatedAt".into()),
        Value::String(updated_at.into()),
    );
    metadata
        .entry(Value::String("tags".into()))
        .or_insert_with(|| Value::Sequence(Vec::new()));

    let yaml = serde_yaml::to_string(&metadata).map_err(|_| AppError::WriteFailed)?;
    Ok(format!("---\n{}---\n\n{}", yaml, content))
}

fn parse_front_matter(document: &str) -> Option<Mapping> {
    let content = document.strip_prefix("---\n")?;
    let end = content.find("\n---\n")?;
    serde_yaml::from_str::<Mapping>(&content[..end]).ok()
}

pub fn read_optional(path: &Path) -> Option<String> {
    fs::read_to_string(path).ok()
}

pub fn replace_atomically(path: &Path, content: &str) -> Result<AtomicReplacement, AppError> {
    replace_bytes_atomically(path, content.as_bytes())
}

pub fn replace_bytes_atomically(
    path: &Path,
    content: &[u8],
) -> Result<AtomicReplacement, AppError> {
    let parent = path.parent().ok_or(AppError::InvalidPath)?;
    fs::create_dir_all(parent).map_err(|_| AppError::WriteFailed)?;
    let temporary = parent.join(format!(".{}.tmp", Uuid::new_v4()));
    let backup = path
        .exists()
        .then(|| parent.join(format!(".{}.bak", Uuid::new_v4())));

    let mut file = File::create(&temporary).map_err(|_| AppError::WriteFailed)?;
    file.write_all(content)
        .and_then(|_| file.sync_all())
        .map_err(|_| AppError::WriteFailed)?;

    if let Some(ref backup_path) = backup {
        fs::rename(path, backup_path).map_err(|_| AppError::WriteFailed)?;
    }
    if fs::rename(&temporary, path).is_err() {
        if let Some(ref backup_path) = backup {
            let _ = fs::rename(backup_path, path);
        }
        let _ = fs::remove_file(temporary);
        return Err(AppError::WriteFailed);
    }

    Ok(AtomicReplacement {
        target: path.to_path_buf(),
        backup,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_removes_path_traversal_characters() {
        assert_eq!(slugify("../../Mi Nota", "nota"), "mi-nota");
        assert_eq!(slugify("   ", "nota"), "nota");
    }

    #[test]
    fn front_matter_keeps_unknown_fields() {
        let previous = "---\ncustom: value\nid: old\n---\n\nText";
        let document = markdown_document(
            Some(previous),
            "new-id",
            "Title",
            "2026-01-01T00:00:00Z",
            "2026-01-02T00:00:00Z",
            "Body",
        )
        .expect("document");
        assert!(document.contains("custom: value"));
        assert!(document.contains("new-id"));
        assert!(document.ends_with("Body"));
    }

    #[test]
    fn atomic_replacement_preserves_previous_until_commit() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("note.md");
        fs::write(&path, "old").expect("old file");
        let replacement = replace_atomically(&path, "new").expect("replace");
        replacement.rollback();
        assert_eq!(fs::read_to_string(path).expect("rolled back"), "old");
    }
}
