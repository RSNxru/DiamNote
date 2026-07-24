import { z } from "zod";

export const noteSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  relativePath: z.string(),
  folderId: z.string().uuid().nullable(),
  content: z.string(),
  excerpt: z.string().nullable(),
  isFavorite: z.boolean(),
  isDeleted: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
  contentHash: z.string(),
});

export type Note = z.infer<typeof noteSchema>;

export type NoteListFilter = "all" | "recent" | "favorites" | "trash";
export type EditorMode = "edit" | "preview" | "split";
export type SaveStatus = "idle" | "editing" | "saving" | "saved" | "error";

export type CreateNoteInput = {
  title?: string;
  folderId?: string | null;
};

export type UpdateNoteInput = {
  title: string;
  content: string;
  expectedUpdatedAt: string;
};
