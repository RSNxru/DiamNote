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
    #[error("La imagen no es un archivo PNG, JPG, GIF o WebP válido.")]
    InvalidImage,
    #[error("La imagen supera el límite permitido de 10 MB.")]
    ImageTooLarge,
    #[error("No se encontró la imagen local solicitada.")]
    ImageNotFound,
    #[error("No fue posible preparar el almacenamiento local.")]
    InitializationFailed,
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
            Self::InvalidImage => "INVALID_IMAGE",
            Self::ImageTooLarge => "IMAGE_TOO_LARGE",
            Self::ImageNotFound => "IMAGE_NOT_FOUND",
            Self::InitializationFailed => "DATABASE_FAILED",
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
