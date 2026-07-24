import { z } from "zod";
import type { CreateFolderInput } from "@/domain/entities/folder";
import type { CreateNoteInput, UpdateNoteInput } from "@/domain/entities/note";
import { DomainError } from "@/domain/errors/domain-error";

const safeNameSchema = z
  .string()
  .trim()
  .min(1, "Escribe un nombre.")
  .max(200, "El nombre no puede superar 200 caracteres.")
  .refine(
    (value) => !/[\\/:*?"<>|]/.test(value),
    "El nombre contiene caracteres no permitidos.",
  )
  .refine(
    (value) => value !== "." && value !== "..",
    "El nombre no es válido.",
  );

export const validateFolderInput = (
  input: CreateFolderInput,
): CreateFolderInput => {
  const result = safeNameSchema.safeParse(input.name);
  if (!result.success)
    throw new DomainError(
      "INVALID_PATH",
      result.error.issues[0]?.message ?? "Nombre inválido.",
    );
  return { ...input, name: result.data };
};

export const normalizeCreateNote = (
  input: CreateNoteInput,
): CreateNoteInput => ({
  ...input,
  title: input.title?.trim() || "Sin título",
});

export const normalizeUpdateNote = (
  input: UpdateNoteInput,
): UpdateNoteInput => ({
  ...input,
  title: input.title.trim() || "Sin título",
});
