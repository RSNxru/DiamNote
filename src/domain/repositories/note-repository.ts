import type {
  CreateNoteInput,
  Note,
  NoteListFilter,
  UpdateNoteInput,
} from "@/domain/entities/note";

export interface NoteRepository {
  create(input: CreateNoteInput): Promise<Note>;
  getById(id: string): Promise<Note | null>;
  list(filter?: NoteListFilter): Promise<Note[]>;
  update(id: string, input: UpdateNoteInput): Promise<Note>;
  move(id: string, folderId: string | null): Promise<Note>;
  setFavorite(id: string, isFavorite: boolean): Promise<Note>;
  moveToTrash(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  deletePermanently(id: string): Promise<void>;
  search(query: string): Promise<Note[]>;
}
