export type DomainErrorCode =
  | "NOTE_NOT_FOUND"
  | "FOLDER_NOT_FOUND"
  | "INVALID_PATH"
  | "WRITE_FAILED"
  | "DATABASE_FAILED"
  | "DUPLICATE_FOLDER"
  | "FOLDER_CYCLE"
  | "DELETE_FAILED"
  | "INVALID_IMAGE"
  | "IMAGE_TOO_LARGE"
  | "IMAGE_NOT_FOUND"
  | "CONFLICT"
  | "NATIVE_UNAVAILABLE"
  | "UNKNOWN";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const errorMessage = (error: unknown): string => {
  if (error instanceof DomainError) return error.message;
  if (error instanceof Error) return error.message;
  return "Ocurrió un error inesperado. Inténtalo nuevamente.";
};
