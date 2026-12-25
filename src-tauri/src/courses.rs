//! Cada curso es un archivo Markdown en `courses/`: los datos van en el front
//! matter y la descripción en el cuerpo. No hay copia en SQLite que pueda desincronizarse.

use std::{fs, path::PathBuf};

use serde::{Deserialize, Serialize};
use serde_yaml::{Mapping, Value};
use uuid::Uuid;

use crate::{
    errors::AppError,
    filesystem::{note_file_name, parse_document, replace_atomically},
    folders,
    notes::{now, valid_title},
    state::AppState,
};

const STATUSES: &[&str] = &["planned", "active", "paused", "done"];

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Lesson {
    pub id: String,
    pub title: String,
    pub done: bool,
    pub note_id: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Module {
    pub id: String,
    pub title: String,
    pub lessons: Vec<Lesson>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Course {
    pub id: String,
    pub title: String,
    pub provider: String,
    pub url: String,
    pub status: String,
    pub folder_id: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
    pub modules: Vec<Module>,
    pub created_at: String,
    pub updated_at: String,
    /// En el archivo la descripción es el cuerpo, no un campo del front matter.
    pub description: String,
}

fn file_name(course: &Course) -> String {
    note_file_name(&course.title, &course.id)
}

fn read_all(state: &AppState) -> Result<Vec<(PathBuf, Course)>, AppError> {
    let entries = fs::read_dir(&state.courses_path).map_err(|_| AppError::CourseNotFound)?;
    let mut courses = Vec::new();
    for entry in entries.filter_map(Result::ok) {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("md") {
            continue;
        }
        let Ok(document) = fs::read_to_string(&path) else {
            continue;
        };
        let (metadata, body) = parse_document(&document);
        let Ok(mut course) = serde_yaml::from_value::<Course>(Value::Mapping(metadata)) else {
            continue;
        };
        if Uuid::parse_str(&course.id).is_err() {
            continue;
        }
        course.description = body;
        courses.push((path, course));
    }
    courses.sort_by(|a, b| b.1.updated_at.cmp(&a.1.updated_at));
    Ok(courses)
}

pub fn list(state: &AppState) -> Result<Vec<Course>, AppError> {
    Ok(read_all(state)?
        .into_iter()
        .map(|(_, course)| course)
        .collect())
}

fn find(state: &AppState, id: &str) -> Result<(PathBuf, Course), AppError> {
    read_all(state)?
        .into_iter()
        .find(|(_, course)| course.id == id)
        .ok_or(AppError::CourseNotFound)
}

pub fn get(state: &AppState, id: &str) -> Result<Course, AppError> {
    Ok(find(state, id)?.1)
}

/// Resumen del curso en texto, para la IA.
pub fn outline(course: &Course) -> String {
    let mut text = format!("Curso: {}\nEstado: {}\n", course.title, course.status);
    for (label, value) in [
        ("Plataforma o institución", Some(&course.provider)),
        ("Inicio", course.start_date.as_ref()),
        ("Entrega", course.due_date.as_ref()),
    ] {
        if let Some(value) = value.filter(|value| !value.is_empty()) {
            text.push_str(&format!("{label}: {value}\n"));
        }
    }
    for module in &course.modules {
        text.push_str(&format!("\n## {}\n", module.title));
        for lesson in &module.lessons {
            let mark = if lesson.done { "x" } else { " " };
            text.push_str(&format!("- [{mark}] {}\n", lesson.title));
        }
    }
    text.push_str(&format!("\n{}", course.description));
    text
}

fn write(state: &AppState, previous: Option<&PathBuf>, course: &Course) -> Result<(), AppError> {
    let mut metadata: Mapping = previous
        .and_then(|path| fs::read_to_string(path).ok())
        .map(|document| parse_document(&document).0)
        .unwrap_or_default();
    let Value::Mapping(fields) = serde_yaml::to_value(course).map_err(|_| AppError::WriteFailed)?
    else {
        return Err(AppError::WriteFailed);
    };
    for (key, value) in fields {
        if key.as_str() != Some("description") {
            metadata.insert(key, value);
        }
    }
    let yaml = serde_yaml::to_string(&metadata).map_err(|_| AppError::WriteFailed)?;
    let path = state.courses_path.join(file_name(course));
    replace_atomically(&path, &format!("---\n{yaml}---\n\n{}", course.description))?.commit()?;
    if let Some(previous) = previous.filter(|previous| **previous != path) {
        fs::remove_file(previous).map_err(|_| AppError::WriteFailed)?;
    }
    Ok(())
}

pub fn create(state: &AppState, title: &str) -> Result<Course, AppError> {
    let _guard = state.writing();
    let title = valid_title(title);
    let connection = state.connect()?;
    let folder = match folders::find_by_name(&connection, None, &title)? {
        Some(folder) => folder,
        None => folders::create_locked(state, &connection, &title, None)?,
    };
    let timestamp = now();
    let course = Course {
        id: Uuid::new_v4().to_string(),
        title,
        status: "active".into(),
        folder_id: Some(folder.id),
        created_at: timestamp.clone(),
        updated_at: timestamp,
        ..Default::default()
    };
    write(state, None, &course)?;
    Ok(course)
}

fn valid_date(value: Option<String>) -> Option<String> {
    value.filter(|date| chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_ok())
}

pub fn update(state: &AppState, mut course: Course) -> Result<Course, AppError> {
    let _guard = state.writing();
    let (path, current) = find(state, &course.id)?;
    if current.updated_at != course.updated_at {
        return Err(AppError::Conflict);
    }
    if !STATUSES.contains(&course.status.as_str()) {
        return Err(AppError::InvalidPath);
    }
    course.title = valid_title(&course.title);
    course.created_at = current.created_at;
    course.updated_at = now();
    course.start_date = valid_date(course.start_date);
    course.due_date = valid_date(course.due_date);
    course.completed_at = if course.status == "done" {
        current.completed_at.or_else(|| Some(now()))
    } else {
        None
    };
    for module in &mut course.modules {
        for id in std::iter::once(&mut module.id)
            .chain(module.lessons.iter_mut().map(|lesson| &mut lesson.id))
        {
            if Uuid::parse_str(id).is_err() {
                *id = Uuid::new_v4().to_string();
            }
        }
    }
    write(state, Some(&path), &course)?;
    Ok(course)
}

/// Quita el curso. Sus notas, su carpeta y sus archivos se conservan.
pub fn delete(state: &AppState, id: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    let (path, _) = find(state, id)?;
    let trash = state.trash_path.join("cursos");
    fs::create_dir_all(&trash).map_err(|_| AppError::DeleteFailed)?;
    let name = path.file_name().ok_or(AppError::DeleteFailed)?;
    fs::rename(&path, trash.join(name)).map_err(|_| AppError::DeleteFailed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::test_state;

    #[test]
    fn a_course_is_a_readable_file_with_its_own_folder() {
        let (_directory, state) = test_state();
        let mut course = create(&state, "Docker desde cero").expect("course");
        assert_eq!(folders::list(&state).expect("folders").len(), 1);

        course.description = "Curso práctico".into();
        course.title = "Docker avanzado".into();
        course.due_date = Some("no es fecha".into());
        course.modules = vec![Module {
            title: "Introducción".into(),
            lessons: vec![Lesson {
                title: "Qué es".into(),
                done: true,
                ..Default::default()
            }],
            ..Default::default()
        }];
        let saved = update(&state, course.clone()).expect("update");
        assert_eq!(saved.due_date, None);

        let files: Vec<_> = fs::read_dir(&state.courses_path)
            .expect("courses")
            .filter_map(Result::ok)
            .collect();
        assert_eq!(files.len(), 1);
        let text = fs::read_to_string(files[0].path()).expect("file");
        assert!(text.contains("Introducción") && text.ends_with("Curso práctico"));

        let loaded = get(&state, &saved.id).expect("loaded");
        assert_eq!(loaded.description, "Curso práctico");
        assert!(loaded.modules[0].lessons[0].done);
        assert!(!loaded.modules[0].id.is_empty());
        assert!(matches!(update(&state, course), Err(AppError::Conflict)));
    }

    #[test]
    fn finishing_and_reopening_controls_the_completion_date() {
        let (_directory, state) = test_state();
        let mut course = create(&state, "Redes").expect("course");
        course.status = "done".into();
        let mut done = update(&state, course).expect("done");
        assert!(done.completed_at.is_some());
        done.status = "active".into();
        assert!(update(&state, done).expect("active").completed_at.is_none());
    }

    #[test]
    fn deleting_a_course_keeps_its_folder() {
        let (_directory, state) = test_state();
        let course = create(&state, "Redes").expect("course");
        delete(&state, &course.id).expect("delete");
        assert!(list(&state).expect("list").is_empty());
        assert_eq!(folders::list(&state).expect("folders").len(), 1);
    }
}
