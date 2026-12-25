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

pub struct NoteDocument<'a> {
    pub id: &'a str,
    pub title: &'a str,
    pub created_at: &'a str,
    pub updated_at: &'a str,
    pub is_favorite: bool,
    pub tags: &'a [String],
    pub content: &'a str,
}

/// Escribe el archivo de una nota conservando los campos que Diamnote no conoce.
pub fn markdown_document(
    existing: Option<&str>,
    note: &NoteDocument<'_>,
) -> Result<String, AppError> {
    let mut metadata = existing
        .map(|document| parse_document(document).0)
        .unwrap_or_default();
    let mut set = |key: &str, value: Value| {
        metadata.insert(Value::String(key.into()), value);
    };
    set("id", Value::String(note.id.into()));
    set("title", Value::String(note.title.into()));
    set("createdAt", Value::String(note.created_at.into()));
    set("updatedAt", Value::String(note.updated_at.into()));
    set(
        "tags",
        Value::Sequence(note.tags.iter().cloned().map(Value::String).collect()),
    );
    if note.is_favorite {
        set("favorite", Value::Bool(true));
    } else {
        metadata.remove("favorite");
    }

    let yaml = serde_yaml::to_string(&metadata).map_err(|_| AppError::WriteFailed)?;
    Ok(format!("---\n{}---\n\n{}", yaml, note.content))
}

/// Separa el front matter del cuerpo. Acepta archivos con BOM o saltos de Windows.
pub fn parse_document(document: &str) -> (Mapping, String) {
    let text = document
        .strip_prefix('\u{feff}')
        .unwrap_or(document)
        .replace("\r\n", "\n");
    let Some(rest) = text.strip_prefix("---\n") else {
        return (Mapping::new(), text);
    };
    let (yaml, body) = if let Some(end) = rest.find("\n---\n") {
        (&rest[..end], &rest[end + 5..])
    } else if let Some(yaml) = rest.strip_suffix("\n---") {
        (yaml, "")
    } else {
        return (Mapping::new(), text);
    };
    match serde_yaml::from_str::<Mapping>(yaml) {
        Ok(metadata) => {
            let body = body.strip_prefix('\n').unwrap_or(body).to_owned();
            (metadata, body)
        }
        Err(_) => (Mapping::new(), text),
    }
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

    fn note<'a>(tags: &'a [String], content: &'a str) -> NoteDocument<'a> {
        NoteDocument {
            id: "new-id",
            title: "Title",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-02T00:00:00Z",
            is_favorite: true,
            tags,
            content,
        }
    }

    #[test]
    fn front_matter_keeps_unknown_fields_even_with_windows_line_endings() {
        let previous = "---\r\ncustom: value\r\nid: old\r\n---\r\n\r\nText";
        let tags = ["redes".to_owned()];
        let document = markdown_document(Some(previous), &note(&tags, "Body")).expect("document");
        assert!(document.contains("custom: value"));
        assert!(document.contains("new-id"));
        assert!(document.contains("favorite: true"));
        assert!(document.contains("- redes"));
        assert!(document.ends_with("Body"));
    }

    #[test]
    fn documents_survive_a_round_trip() {
        for content in [
            "",
            "Hola\n\n---\n\nfin",
            "\n\nempieza con espacios",
            "---\nraro",
        ] {
            let document = markdown_document(None, &note(&[], content)).expect("document");
            assert_eq!(parse_document(&document).1, content);
        }
        assert_eq!(parse_document("sin metadatos").1, "sin metadatos");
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
