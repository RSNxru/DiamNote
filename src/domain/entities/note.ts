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
  tags: z.array(z.string()),
});

export type Note = z.infer<typeof noteSchema>;

export type NoteListFilter =
  | { kind: "all" | "recent" | "favorites" | "trash" }
  | { kind: "folder"; folderId: string }
  | { kind: "tag"; tag: string };
export type EditorMode = "edit" | "preview" | "split";
export type SaveStatus = "idle" | "editing" | "saving" | "saved" | "error";

export type CreateNoteInput = {
  title?: string;
  folderId?: string | null;
  content?: string;
  tags?: string[];
};

export type UpdateNoteInput = {
  title: string;
  content: string;
  expectedUpdatedAt: string;
};

export const noteLinkSchema = z.object({
  sourceId: z.string(),
  target: z.string(),
  targetId: z.string().nullable(),
});

export type NoteLink = z.infer<typeof noteLinkSchema>;

export const searchHitSchema = z.object({
  kind: z.enum(["note", "attachment"]),
  id: z.string(),
  title: z.string(),
  snippet: z.string(),
});

export type SearchHit = z.infer<typeof searchHitSchema>;
