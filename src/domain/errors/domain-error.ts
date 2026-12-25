export type DomainErrorCode =
  | "CONFLICT"
  | "INVALID_PATH"
  | "AI_KEY_MISSING"
  | "NATIVE_UNAVAILABLE"
  | "UNKNOWN"
  // Los demás códigos llegan del motor nativo con su mensaje ya redactado.
  | (string & {});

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
