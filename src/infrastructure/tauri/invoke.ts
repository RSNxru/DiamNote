import { invoke } from "@tauri-apps/api/core";
import type { DomainErrorCode } from "@/domain/errors/domain-error";
import { DomainError } from "@/domain/errors/domain-error";

type NativeError = { code?: string; message?: string };

const knownCodes = new Set<DomainErrorCode>([
  "NOTE_NOT_FOUND",
  "FOLDER_NOT_FOUND",
  "INVALID_PATH",
  "WRITE_FAILED",
  "DATABASE_FAILED",
  "DUPLICATE_FOLDER",
  "FOLDER_CYCLE",
  "DELETE_FAILED",
  "INVALID_IMAGE",
  "IMAGE_TOO_LARGE",
  "IMAGE_NOT_FOUND",
  "CONFLICT",
]);

const toDomainError = (error: unknown): DomainError => {
  const candidate = error as NativeError;
  if (candidate && typeof candidate === "object") {
    if (knownCodes.has(candidate.code as DomainErrorCode)) {
      return new DomainError(
        candidate.code as DomainErrorCode,
        candidate.message ?? "No fue posible completar la operación local.",
      );
    }
  }
  return new DomainError(
    "NATIVE_UNAVAILABLE",
    "El almacenamiento local necesita la aplicación de escritorio. Inicia Diamnote con “pnpm tauri dev”.",
  );
};

export const invokeNative = async <T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> => {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw toDomainError(error);
  }
};
