import {
  noteSchema,
  type CreateNoteInput,
  type Note,
  type NoteListFilter,
  type UpdateNoteInput,
} from "@/domain/entities/note";
import type { NoteRepository } from "@/domain/repositories/note-repository";
import { invokeNative } from "@/infrastructure/tauri/invoke";

const parseNote = (value: unknown): Note => noteSchema.parse(value);
const parseNotes = (value: unknown): Note[] => noteSchema.array().parse(value);

export class TauriNoteRepository implements NoteRepository {
  async create(input: CreateNoteInput): Promise<Note> {
    return parseNote(await invokeNative("create_note", { input }));
  }

  async getById(id: string): Promise<Note | null> {
    const value = await invokeNative<unknown>("get_note_by_id", { id });
    return value === null ? null : parseNote(value);
  }

  async list(filter: NoteListFilter = "all"): Promise<Note[]> {
    return parseNotes(await invokeNative("list_notes", { filter }));
  }

  async update(id: string, input: UpdateNoteInput): Promise<Note> {
    return parseNote(await invokeNative("update_note", { id, input }));
  }

  async move(id: string, folderId: string | null): Promise<Note> {
    return parseNote(await invokeNative("move_note", { id, folderId }));
  }

  async setFavorite(id: string, isFavorite: boolean): Promise<Note> {
    return parseNote(
      await invokeNative("set_note_favorite", { id, isFavorite }),
    );
  }

  async moveToTrash(id: string): Promise<void> {
    await invokeNative("move_note_to_trash", { id });
  }

  async restore(id: string): Promise<void> {
    await invokeNative("restore_note", { id });
  }

  async deletePermanently(id: string): Promise<void> {
    await invokeNative("delete_note_permanently", { id });
  }

  async search(query: string): Promise<Note[]> {
    return parseNotes(await invokeNative("search_notes", { query }));
  }
}
