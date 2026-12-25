use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

use rusqlite::{params, Connection, OptionalExtension};
use tauri::http::{header, Request, Response, StatusCode};
use uuid::Uuid;

use crate::{
    courses,
    errors::AppError,
    filesystem::{replace_bytes_atomically, safe_join, slugify},
    models::Attachment,
    notes::{self, now},
    state::AppState,
};

pub const MAXIMUM_FILE_BYTES: usize = 100 * 1024 * 1024;
const MAXIMUM_TEXT_CHARACTERS: usize = 2_000_000;
const RANGE_CHUNK: u64 = 4 * 1024 * 1024;
const COLUMNS: &str = "id, owner_id, owner_kind, file_name, relative_path, mime_type, size, text_content IS NOT NULL AS has_text, created_at";

const TEXT_EXTENSIONS: &[&str] = &[
    "txt", "md", "csv", "tsv", "json", "xml", "yaml", "yml", "toml", "ini", "log", "html", "htm",
    "css", "js", "ts", "tsx", "jsx", "py", "rs", "java", "c", "h", "cpp", "cs", "go", "php", "rb",
    "sql", "sh", "ps1", "bat", "srt", "vtt", "tex",
];
/// Lo único que se abre con su programa. Lo demás (ejecutables, scripts, accesos
/// directos, documentos con macros…) solo se muestra en su carpeta.
const OPENABLE_EXTENSIONS: &[&str] = &[
    "pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "rtf", "epub", "txt", "md", "csv", "tsv",
    "log", "srt", "vtt", "png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "heic", "avif",
    "mp3", "wav", "ogg", "opus", "m4a", "flac", "aac", "mp4", "m4v", "webm", "mov", "mkv", "avi",
];
const MAXIMUM_OFFICE_BYTES: u64 = 20 * 1024 * 1024;
const MAXIMUM_SLIDES: usize = 500;

fn extension(name: &str) -> String {
    Path::new(name)
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_lowercase()
}

pub fn mime_type(name: &str) -> String {
    mime_guess::from_path(name)
        .first_raw()
        .unwrap_or("application/octet-stream")
        .to_owned()
}

/// Decide por el nombre real en disco, no por la referencia recibida.
pub fn can_open(file: &Path) -> bool {
    file.canonicalize().is_ok_and(|real| {
        real.file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| OPENABLE_EXTENSIONS.contains(&extension(name).as_str()))
    })
}

/// Texto buscable de formatos simples y de Office. Los PDF los lee la interfaz.
fn extract_text(name: &str, bytes: &[u8]) -> Option<String> {
    let extension = extension(name);
    let text = if TEXT_EXTENSIONS.contains(&extension.as_str()) {
        String::from_utf8(bytes.to_vec()).ok()?
    } else if matches!(extension.as_str(), "docx" | "pptx") {
        office_text(&extension, bytes)?
    } else {
        return None;
    };
    clip_text(&text)
}

fn clip_text(text: &str) -> Option<String> {
    let clipped: String = text.chars().take(MAXIMUM_TEXT_CHARACTERS).collect();
    (!clipped.trim().is_empty()).then_some(clipped)
}

fn office_text(extension: &str, bytes: &[u8]) -> Option<String> {
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes)).ok()?;
    let mut parts: Vec<String> = archive
        .file_names()
        .filter_map(|name| name.ok().map(|name| name.into_owned()))
        .filter(|name| {
            if extension == "docx" {
                name == "word/document.xml"
            } else {
                name.starts_with("ppt/slides/slide") && name.ends_with(".xml")
            }
        })
        .collect();
    parts.sort_by_key(|name| (name.len(), name.clone()));
    parts.truncate(MAXIMUM_SLIDES);
    let mut output = String::new();
    // Un solo presupuesto para todo el documento: un ZIP pequeño puede expandirse a gigas.
    let mut remaining = MAXIMUM_OFFICE_BYTES;
    for part in parts {
        let mut bytes = Vec::new();
        archive
            .by_name(&part)
            .ok()?
            .take(remaining)
            .read_to_end(&mut bytes)
            .ok()?;
        remaining -= bytes.len() as u64;
        let xml = String::from_utf8_lossy(&bytes);
        for piece in xml.split('<').skip(1) {
            let (tag, text) = piece.split_once('>').unwrap_or((piece, ""));
            if tag == "/w:p" || tag == "/a:p" {
                output.push('\n');
            }
            output.push_str(text);
        }
        output.push('\n');
        if remaining == 0 || output.len() >= MAXIMUM_TEXT_CHARACTERS {
            break;
        }
    }
    Some(
        output
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&apos;", "'")
            .replace("&amp;", "&"),
    )
}

pub fn get(connection: &Connection, id: &str) -> Result<Attachment, AppError> {
    connection
        .query_row(
            &format!("SELECT {COLUMNS} FROM attachments WHERE id = ?1"),
            [id],
            Attachment::from_row,
        )
        .optional()?
        .ok_or(AppError::AttachmentNotFound)
}

pub fn list(state: &AppState) -> Result<Vec<Attachment>, AppError> {
    let connection = state.connect()?;
    let mut statement = connection.prepare(&format!(
        "SELECT {COLUMNS} FROM attachments ORDER BY created_at DESC, file_name"
    ))?;
    let attachments = statement
        .query_map([], Attachment::from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(attachments)
}

pub fn text(connection: &Connection, id: &str) -> Result<Option<String>, AppError> {
    connection
        .query_row(
            "SELECT text_content FROM attachments WHERE id = ?1",
            [id],
            |row| row.get(0),
        )
        .optional()?
        .ok_or(AppError::AttachmentNotFound)
}

pub fn set_text(state: &AppState, id: &str, text: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    // El texto vacío también se guarda: indica que ya se revisó (por ejemplo, un PDF escaneado).
    let value = clip_text(text).unwrap_or_default();
    let changed = state.connect()?.execute(
        "UPDATE attachments SET text_content = ?1 WHERE id = ?2",
        params![value, id],
    )?;
    if changed == 1 {
        Ok(())
    } else {
        Err(AppError::AttachmentNotFound)
    }
}

pub fn save(
    state: &AppState,
    owner_kind: &str,
    owner_id: &str,
    file_name: &str,
    bytes: &[u8],
) -> Result<Attachment, AppError> {
    let _guard = state.writing();
    save_locked(
        state,
        &state.connect()?,
        owner_kind,
        owner_id,
        file_name,
        bytes,
    )
}

pub fn save_locked(
    state: &AppState,
    connection: &Connection,
    owner_kind: &str,
    owner_id: &str,
    file_name: &str,
    bytes: &[u8],
) -> Result<Attachment, AppError> {
    Uuid::parse_str(owner_id).map_err(|_| AppError::InvalidPath)?;
    match owner_kind {
        "note" if !notes::get(connection, owner_id)?.is_deleted => {}
        "course" => {
            courses::get(state, owner_id)?;
        }
        _ => return Err(AppError::InvalidPath),
    }
    if bytes.len() > MAXIMUM_FILE_BYTES {
        return Err(AppError::FileTooLarge);
    }
    let display_name = display_name(file_name);
    let suffix = extension(&display_name);
    let stem = Path::new(&display_name)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("archivo");
    let mut stored = format!("{}-{}", Uuid::new_v4(), slugify(stem, "archivo"));
    if !suffix.is_empty() && suffix.chars().all(char::is_alphanumeric) {
        stored = format!("{stored}.{suffix}");
    }
    let relative_path = format!("assets/{owner_id}/{stored}");
    let absolute_path = safe_join(&state.vault_path, &relative_path)?;
    replace_bytes_atomically(&absolute_path, bytes)?.commit()?;
    let result = insert_row(
        connection,
        owner_kind,
        owner_id,
        &display_name,
        &relative_path,
        bytes,
    );
    if result.is_err() {
        let _ = fs::remove_file(absolute_path);
    }
    result
}

fn display_name(file_name: &str) -> String {
    let cleaned: String = file_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .chars()
        .filter(|character| !character.is_control())
        .take(200)
        .collect();
    if cleaned.trim().is_empty() {
        "archivo".to_owned()
    } else {
        cleaned.trim().to_owned()
    }
}

fn insert_row(
    connection: &Connection,
    owner_kind: &str,
    owner_id: &str,
    file_name: &str,
    relative_path: &str,
    bytes: &[u8],
) -> Result<Attachment, AppError> {
    let id = Uuid::new_v4().to_string();
    connection.execute(
        "INSERT INTO attachments(id, owner_id, owner_kind, file_name, relative_path, mime_type, size, text_content, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            id,
            owner_id,
            owner_kind,
            file_name,
            relative_path,
            mime_type(file_name),
            bytes.len() as i64,
            extract_text(file_name, bytes),
            now()
        ],
    )?;
    get(connection, &id)
}

/// Registra los archivos que están en `assets/` pero no en el índice.
pub fn register_missing(state: &AppState, connection: &Connection) -> Result<usize, AppError> {
    let mut added = 0;
    let Ok(owners) = fs::read_dir(&state.assets_path) else {
        return Ok(0);
    };
    let courses = courses::list(state)?;
    for owner in owners.filter_map(Result::ok) {
        let owner_id = owner.file_name().to_string_lossy().into_owned();
        if Uuid::parse_str(&owner_id).is_err() {
            continue;
        }
        let kind = if courses.iter().any(|course| course.id == owner_id) {
            "course"
        } else {
            "note"
        };
        let Ok(files) = fs::read_dir(owner.path()) else {
            continue;
        };
        for file in files.filter_map(Result::ok) {
            let stored = file.file_name().to_string_lossy().into_owned();
            if stored.starts_with('.') || !file.path().is_file() {
                continue;
            }
            let relative_path = format!("assets/{owner_id}/{stored}");
            let known: i64 = connection.query_row(
                "SELECT COUNT(*) FROM attachments WHERE relative_path = ?1",
                [&relative_path],
                |row| row.get(0),
            )?;
            if known > 0 {
                continue;
            }
            // `<uuid>-nombre.ext` → `nombre.ext`
            let name = stored
                .get(37..)
                .filter(|_| {
                    stored
                        .get(..36)
                        .is_some_and(|id| Uuid::parse_str(id).is_ok())
                })
                .unwrap_or(&stored);
            let bytes = fs::read(file.path()).map_err(|_| AppError::AttachmentNotFound)?;
            insert_row(connection, kind, &owner_id, name, &relative_path, &bytes)?;
            added += 1;
        }
    }
    Ok(added)
}

pub fn delete(state: &AppState, id: &str) -> Result<(), AppError> {
    let _guard = state.writing();
    let connection = state.connect()?;
    let attachment = get(&connection, id)?;
    let path = resolve(state, &attachment.path)?;
    if path.exists() {
        fs::remove_file(path).map_err(|_| AppError::DeleteFailed)?;
    }
    connection.execute("DELETE FROM attachments WHERE id = ?1", [id])?;
    Ok(())
}

/// Convierte `/assets/<uuid>/<archivo>` en una ruta real dentro de la bóveda.
pub fn resolve(state: &AppState, reference: &str) -> Result<PathBuf, AppError> {
    let relative = reference
        .strip_prefix("/assets/")
        .ok_or(AppError::InvalidPath)?;
    let mut parts = relative.split('/');
    let (Some(owner), Some(file), None) = (parts.next(), parts.next(), parts.next()) else {
        return Err(AppError::InvalidPath);
    };
    if Uuid::parse_str(owner).is_err() || file.is_empty()
        || file.contains(['\\', ':'])
        // Windows ignora el punto o espacio final: `x.exe.` abriría `x.exe`.
        || file.ends_with(['.', ' '])
    {
        return Err(AppError::InvalidPath);
    }
    safe_join(&state.assets_path, &format!("{owner}/{file}"))
}

const ALLOWED_ORIGINS: &[&str] = &[
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
    "http://localhost:1420",
];

/// Entrega los archivos de la bóveda a la ventana sin revelar rutas del equipo.
pub fn serve(state: &AppState, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let failure = |status: StatusCode| {
        Response::builder()
            .status(status)
            .body(Vec::new())
            .unwrap_or_default()
    };
    let reference = percent_encoding::percent_decode_str(request.uri().path()).decode_utf8_lossy();
    let Ok(path) = resolve(state, &reference) else {
        return failure(StatusCode::FORBIDDEN);
    };
    let Ok(mut file) = File::open(&path) else {
        return failure(StatusCode::NOT_FOUND);
    };
    let size = file.metadata().map(|data| data.len()).unwrap_or(0);
    let mime = mime_type(&reference);
    let is_script_like =
        mime.contains("html") || mime.contains("javascript") || mime.contains("xml");
    // HTML, XML y scripts se muestran como texto; SVG solo funciona como imagen.
    let shown_as_text = mime.starts_with("text/") || (is_script_like && mime != "image/svg+xml");
    let content_type = if shown_as_text {
        "text/plain; charset=utf-8".to_owned()
    } else {
        mime
    };
    let mut response = Response::builder()
        .header(header::CONTENT_TYPE, &content_type)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
    if content_type != "application/pdf" {
        response = response.header(
            header::CONTENT_SECURITY_POLICY,
            "sandbox; default-src 'none'; style-src 'unsafe-inline'",
        );
    }
    if let Some(origin) = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|value| value.to_str().ok())
        .filter(|origin| ALLOWED_ORIGINS.contains(origin))
    {
        response = response.header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    }

    let range = request
        .headers()
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| parse_range(value, size));
    let mut body = Vec::new();
    let read = match range {
        Some((start, end)) => {
            response = response
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{size}"));
            file.seek(SeekFrom::Start(start))
                .and_then(|_| file.take(end - start + 1).read_to_end(&mut body))
        }
        None => file.read_to_end(&mut body),
    };
    if read.is_err() {
        return failure(StatusCode::INTERNAL_SERVER_ERROR);
    }
    response
        .header(header::CONTENT_LENGTH, body.len())
        .body(body)
        .unwrap_or_else(|_| failure(StatusCode::INTERNAL_SERVER_ERROR))
}

fn parse_range(value: &str, size: u64) -> Option<(u64, u64)> {
    let (start, end) = value.strip_prefix("bytes=")?.split_once('-')?;
    if size == 0 {
        return None;
    }
    let (start, end) = if start.is_empty() {
        (size.saturating_sub(end.parse().ok()?), size - 1)
    } else {
        let start = start.parse().ok()?;
        (start, end.parse().unwrap_or(size - 1).min(size - 1))
    };
    (start <= end && start < size).then(|| (start, end.min(start + RANGE_CHUNK - 1)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{models::CreateNoteInput, state::test_state};

    fn note(state: &AppState) -> String {
        notes::create(state, CreateNoteInput::default())
            .expect("note")
            .id
    }

    #[test]
    fn saved_files_are_searchable_and_served_with_ranges() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        let saved = save(&state, "note", &owner, "Guía Redes.txt", b"protocolo tcp").expect("save");
        assert_eq!(saved.file_name, "Guía Redes.txt");
        assert_eq!(
            notes::search(&state, "protocolo").expect("search")[0].kind,
            "attachment"
        );

        let encoded =
            percent_encoding::utf8_percent_encode(&saved.path, percent_encoding::CONTROLS)
                .to_string();
        let request = Request::builder()
            .uri(format!("http://vault.localhost{encoded}"))
            .header(header::RANGE, "bytes=0-8")
            .body(Vec::new())
            .expect("request");
        let response = serve(&state, &request);
        assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(response.body(), b"protocolo");
    }

    #[test]
    fn paths_cannot_leave_the_vault() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        for bad in [
            "/assets/../secreto.txt".to_owned(),
            format!("/assets/{owner}/../../vault/x"),
            format!("/assets/{owner}/.."),
            format!("/assets/{owner}/C:x"),
            format!("/assets/{owner}/x.exe."),
            format!("/assets/{owner}/x.exe "),
            "/notes/a.md".to_owned(),
            format!("/assets/{owner}/a\\b"),
        ] {
            assert!(resolve(&state, &bad).is_err(), "{bad}");
        }
        let saved = save(&state, "note", &owner, "..\\..\\malo.exe", b"x").expect("save");
        assert_eq!(saved.file_name, "malo.exe");
        assert!(!can_open(&resolve(&state, &saved.path).expect("path")));
    }

    #[test]
    fn only_known_documents_open_directly() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        for (name, allowed) in [
            ("guia.PDF", true),
            ("clase.mp3", true),
            ("macro.docm", false),
            ("atajo.lnk", false),
            ("script.py", false),
            ("pagina.html", false),
            ("sin-extension", false),
        ] {
            let saved = save(&state, "note", &owner, name, b"x").expect("save");
            let file = resolve(&state, &saved.path).expect("path");
            assert_eq!(can_open(&file), allowed, "{name}");
        }
    }

    #[test]
    fn office_text_stops_at_one_shared_limit() {
        use std::io::Write;
        let mut bytes = std::io::Cursor::new(Vec::new());
        let mut archive = zip::ZipWriter::new(&mut bytes);
        let slide = format!("<a:p>{}</a:p>", "a".repeat(9 * 1024 * 1024));
        for index in 0..5 {
            archive
                .start_file(
                    format!("ppt/slides/slide{index}.xml"),
                    zip::write::SimpleFileOptions::default(),
                )
                .expect("entry");
            archive.write_all(slide.as_bytes()).expect("slide");
        }
        archive.finish().expect("zip");
        let text = extract_text("bomba.pptx", bytes.get_ref()).expect("text");
        assert_eq!(text.chars().count(), MAXIMUM_TEXT_CHARACTERS);
    }

    #[test]
    fn web_pages_are_never_served_as_pages() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        for name in ["a.html", "a.js", "a.xhtml"] {
            let saved = save(&state, "note", &owner, name, b"<script>").expect("save");
            let request = Request::builder()
                .uri(format!("http://vault.localhost{}", saved.path))
                .body(Vec::new())
                .expect("request");
            let response = serve(&state, &request);
            assert_eq!(
                response.headers()[header::CONTENT_TYPE],
                "text/plain; charset=utf-8",
                "{name}"
            );
        }
    }

    #[test]
    fn the_index_is_rebuilt_from_the_files() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        let saved = save(&state, "note", &owner, "apunte.txt", b"hola").expect("save");
        let connection = state.connect().expect("db");
        connection
            .execute("DELETE FROM attachments", [])
            .expect("lost index");
        assert_eq!(register_missing(&state, &connection).expect("sync"), 1);
        let recovered = list(&state).expect("list").remove(0);
        assert_eq!(recovered.path, saved.path);
        assert_eq!(recovered.file_name, "apunte.txt");
    }

    #[test]
    fn deleting_a_note_forever_removes_its_files() {
        let (_directory, state) = test_state();
        let owner = note(&state);
        let saved = save(&state, "note", &owner, "a.txt", b"hola").expect("save");
        notes::trash(&state, &owner).expect("trash");
        notes::delete_permanently(&state, &owner).expect("delete");
        assert!(list(&state).expect("list").is_empty());
        assert!(!resolve(&state, &saved.path).expect("path").exists());
    }

    #[test]
    fn ranges_are_validated() {
        assert_eq!(parse_range("bytes=2-4", 10), Some((2, 4)));
        assert_eq!(parse_range("bytes=2-", 10), Some((2, 9)));
        assert_eq!(parse_range("bytes=-3", 10), Some((7, 9)));
        assert_eq!(parse_range("bytes=20-", 10), None);
        assert_eq!(parse_range("bytes=0-", 0), None);
    }
}
