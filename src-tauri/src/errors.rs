use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("No se encontró la nota solicitada.")]
    NoteNotFound,
    #[error("No se encontró la carpeta seleccionada.")]
    FolderNotFound,
    #[error("El nombre o la ruta no son válidos.")]
    InvalidPath,
    #[error("Ya existe una carpeta con ese nombre en esta ubicación.")]
    DuplicateFolder,
    #[error("Una carpeta no puede moverse dentro de sí misma.")]
    FolderCycle,
    #[error("La nota cambió en otra operación. Recarga antes de volver a guardar.")]
    Conflict,
    #[error("No fue posible guardar el archivo sin alterar la versión anterior.")]
    WriteFailed,
    #[error("No fue posible actualizar el índice local.")]
    DatabaseFailed,
    #[error("No fue posible eliminar el archivo.")]
    DeleteFailed,
    #[error("No fue posible preparar el almacenamiento local.")]
    InitializationFailed,
    #[error("No se encontró el archivo adjunto.")]
    AttachmentNotFound,
    #[error("El archivo supera el límite permitido de 100 MB.")]
    FileTooLarge,
    #[error("No se encontró el curso solicitado.")]
    CourseNotFound,
    #[error("El archivo elegido no es una copia de seguridad válida de Diamnote.")]
    InvalidBackup,
    #[error("No fue posible crear la copia de seguridad.")]
    BackupFailed,
    #[error("Agrega tu clave de Claude en Configuración para usar la IA.")]
    AiKeyMissing,
    #[error("No fue posible usar el almacén de claves de Windows.")]
    KeyStoreFailed,
    #[error("{0}")]
    Ai(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::NoteNotFound => "NOTE_NOT_FOUND",
            Self::FolderNotFound => "FOLDER_NOT_FOUND",
            Self::InvalidPath => "INVALID_PATH",
            Self::DuplicateFolder => "DUPLICATE_FOLDER",
            Self::FolderCycle => "FOLDER_CYCLE",
            Self::Conflict => "CONFLICT",
            Self::WriteFailed => "WRITE_FAILED",
            Self::DatabaseFailed => "DATABASE_FAILED",
            Self::DeleteFailed => "DELETE_FAILED",
            Self::InitializationFailed => "DATABASE_FAILED",
            Self::AttachmentNotFound => "ATTACHMENT_NOT_FOUND",
            Self::FileTooLarge => "FILE_TOO_LARGE",
            Self::CourseNotFound => "COURSE_NOT_FOUND",
            Self::InvalidBackup => "INVALID_BACKUP",
            Self::BackupFailed => "BACKUP_FAILED",
            Self::AiKeyMissing => "AI_KEY_MISSING",
            Self::KeyStoreFailed => "KEY_STORE_FAILED",
            Self::Ai(_) => "AI_FAILED",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        #[derive(Serialize)]
        #[serde(rename_all = "camelCase")]
        struct ErrorPayload<'a> {
            code: &'a str,
            message: String,
        }

        ErrorPayload {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(_: rusqlite::Error) -> Self {
        Self::DatabaseFailed
    }
}
