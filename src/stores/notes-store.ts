import { create } from "zustand";
import {
  normalizeCreateNote,
  normalizeUpdateNote,
  validateFolderInput,
} from "@/application/services";
import type { CreateFolderInput, Folder } from "@/domain/entities/folder";
import type {
  Note,
  NoteListFilter,
  UpdateNoteInput,
} from "@/domain/entities/note";
import { errorMessage } from "@/domain/errors/domain-error";
import { folderRepository, noteRepository } from "@/lib/repositories";

type NotesState = {
  notes: Note[];
  folders: Folder[];
  selectedNoteId: string | null;
  filter: NoteListFilter;
  query: string;
  isLoading: boolean;
  error: string | null;
  searchSequence: number;
  initialize: () => Promise<void>;
  refresh: () => Promise<void>;
  selectNote: (id: string | null) => void;
  setFilter: (filter: NoteListFilter) => Promise<void>;
  search: (query: string) => Promise<void>;
  createNote: (folderId?: string | null) => Promise<Note | null>;
  updateNote: (id: string, input: UpdateNoteInput) => Promise<Note>;
  moveNote: (id: string, folderId: string | null) => Promise<void>;
  toggleFavorite: (note: Note) => Promise<void>;
  trashNote: (id: string) => Promise<void>;
  restoreNote: (id: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  createFolder: (input: CreateFolderInput) => Promise<Folder | null>;
  renameFolder: (id: string, name: string) => Promise<void>;
  clearError: () => void;
};

const replaceNote = (notes: Note[], note: Note): Note[] =>
  notes
    .map((current) => (current.id === note.id ? note : current))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  folders: [],
  selectedNoteId: null,
  filter: "all",
  query: "",
  isLoading: true,
  error: null,
  searchSequence: 0,

  initialize: async () => {
    set({ isLoading: true, error: null });
    try {
      const [notes, folders] = await Promise.all([
        noteRepository.list("all"),
        folderRepository.listTree(),
      ]);
      set({ notes, folders, isLoading: false });
    } catch (error) {
      set({ error: errorMessage(error), isLoading: false });
    }
  },

  refresh: async () => {
    const { filter, query } = get();
    const notes = query.trim()
      ? await noteRepository.search(query)
      : await noteRepository.list(filter);
    const folders = await folderRepository.listTree();
    set({ notes, folders });
  },

  selectNote: (selectedNoteId) => set({ selectedNoteId }),

  setFilter: async (filter) => {
    set({ filter, query: "", isLoading: true, error: null });
    try {
      const notes = await noteRepository.list(filter);
      set({
        notes,
        isLoading: false,
        selectedNoteId: filter === "trash" ? null : get().selectedNoteId,
      });
    } catch (error) {
      set({ error: errorMessage(error), isLoading: false });
    }
  },

  search: async (query) => {
    const sequence = get().searchSequence + 1;
    set({ query, searchSequence: sequence });
    await new Promise((resolve) => window.setTimeout(resolve, 250));
    if (get().searchSequence !== sequence) return;
    try {
      const currentFilter = get().filter;
      let notes: Note[];
      if (!query.trim()) {
        notes = await noteRepository.list(currentFilter);
      } else if (currentFilter === "trash") {
        const normalizedQuery = query.trim().toLocaleLowerCase();
        notes = (await noteRepository.list("trash")).filter(
          (note) =>
            note.title.toLocaleLowerCase().includes(normalizedQuery) ||
            note.content.toLocaleLowerCase().includes(normalizedQuery),
        );
      } else {
        notes = await noteRepository.search(query);
      }
      if (get().searchSequence === sequence) set({ notes, error: null });
    } catch (error) {
      if (get().searchSequence === sequence)
        set({ error: errorMessage(error) });
    }
  },

  createNote: async (folderId = null) => {
    try {
      const note = await noteRepository.create(
        normalizeCreateNote({ folderId }),
      );
      set((state) => ({
        notes: [note, ...state.notes],
        selectedNoteId: note.id,
        filter: "all",
        query: "",
        error: null,
      }));
      return note;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  },

  updateNote: async (id, input) => {
    const note = await noteRepository.update(id, normalizeUpdateNote(input));
    set((state) => ({ notes: replaceNote(state.notes, note), error: null }));
    return note;
  },

  moveNote: async (id, folderId) => {
    try {
      const note = await noteRepository.move(id, folderId);
      set((state) => ({ notes: replaceNote(state.notes, note), error: null }));
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  toggleFavorite: async (note) => {
    try {
      const updated = await noteRepository.setFavorite(
        note.id,
        !note.isFavorite,
      );
      set((state) => ({
        notes: replaceNote(state.notes, updated),
        error: null,
      }));
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  trashNote: async (id) => {
    try {
      await noteRepository.moveToTrash(id);
      set((state) => ({
        notes: state.notes.filter((note) => note.id !== id),
        selectedNoteId: null,
        error: null,
      }));
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  restoreNote: async (id) => {
    try {
      await noteRepository.restore(id);
      await get().refresh();
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  deleteNote: async (id) => {
    try {
      await noteRepository.deletePermanently(id);
      set((state) => ({
        notes: state.notes.filter((note) => note.id !== id),
        selectedNoteId: null,
        error: null,
      }));
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  createFolder: async (input) => {
    try {
      const folder = await folderRepository.create(validateFolderInput(input));
      set((state) => ({
        folders: [...state.folders, folder].sort((a, b) =>
          a.relativePath.localeCompare(b.relativePath),
        ),
        error: null,
      }));
      return folder;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  },

  renameFolder: async (id, name) => {
    try {
      await folderRepository.rename(id, validateFolderInput({ name }).name);
      await get().refresh();
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  clearError: () => set({ error: null }),
}));
