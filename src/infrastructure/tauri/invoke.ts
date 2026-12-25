import {
  invoke,
  isTauri,
  type InvokeArgs,
  type InvokeOptions,
} from "@tauri-apps/api/core";
import { DomainError } from "@/domain/errors/domain-error";

const toDomainError = (error: unknown): DomainError => {
  if (!isTauri())
    return new DomainError(
      "NATIVE_UNAVAILABLE",
      "El almacenamiento local necesita la aplicación de escritorio. Inicia Diamnote con “pnpm tauri dev”.",
    );
  if (error && typeof error === "object") {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (typeof code === "string" && typeof message === "string")
      return new DomainError(code, message);
  }
  return new DomainError(
    "UNKNOWN",
    "No fue posible completar la operación local.",
  );
};

export const invokeNative = async <T>(
  command: string,
  args?: InvokeArgs,
  options?: InvokeOptions,
): Promise<T> => {
  try {
    return await invoke<T>(command, args, options);
  } catch (error) {
    throw toDomainError(error);
  }
};
