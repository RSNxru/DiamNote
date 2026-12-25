import { create } from "zustand";
import { findNoteByTitle, wikiLinkBase } from "@/application/knowledge";
import { dailyNote } from "@/application/templates";
import type { Attachment } from "@/domain/entities/attachment";
import type {
  CreateNoteInput,
  EditorMode,
  NoteListFilter,
} from "@/domain/entities/note";
import { useNotesStore } from "@/stores/notes-store";

export type AppView = "notes" | "courses" | "files" | "brain";
type SaveHandler = () => Promise<boolean>;

type UiState = {
  view: AppView;
  filter: NoteListFilter;
  query: string;
  selectedNoteId: string | null;
  selectedCourseId: string | null;
  editorMode: EditorMode;
  viewer: Attachment | null;
  paletteOpen: boolean;
  aiOpen: boolean;
  setQuery: (query: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  setPaletteOpen: (open: boolean) => void;
  setAiOpen: (open: boolean) => void;
  setViewer: (viewer: Attachment | null) => void;
  setView: (view: AppView) => Promise<void>;
  setFilter: (filter: NoteListFilter) => Promise<void>;
  openNote: (id: string | null) => Promise<void>;
  /** Abre la nota de un `[[enlace]]`; si no existe, la crea. */
  openTarget: (target: string) => Promise<void>;
  openAttachment: (path: string) => void;
  openCourse: (id: string | null) => Promise<void>;
  newNote: (input?: CreateNoteInput) => Promise<void>;
  openDaily: () => Promise<void>;
};

let saveHandler: SaveHandler | null = null;

/** El editor abierto registra aquí cómo guardar lo pendiente. */
export const registerSaveHandler = (handler: SaveHandler): (() => void) => {
  saveHandler = handler;
  return () => {
    if (saveHandler === handler) saveHandler = null;
  };
};

export const savePending = (): Promise<boolean> =>
  saveHandler ? saveHandler() : Promise.resolve(true);

const decoded = (path: string): string => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

export const useUiStore = create<UiState>((set, get) => {
  /** Nunca se cambia de lugar con texto sin guardar. */
  const go = async (next: Partial<UiState>) => {
    if (await savePending()) set(next);
  };

  return {
    view: "notes",
    filter: { kind: "all" },
    query: "",
    selectedNoteId: null,
    selectedCourseId: null,
    editorMode: "edit",
    viewer: null,
    paletteOpen: false,
    aiOpen: false,
    setQuery: (query) => set({ query }),
    setEditorMode: (editorMode) => set({ editorMode }),
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    setAiOpen: (aiOpen) => set({ aiOpen }),
    setViewer: (viewer) => set({ viewer }),
    setView: (view) => go({ view }),
    setFilter: (filter) =>
      go({ view: "notes", filter, query: "", selectedNoteId: null }),
    openNote: (selectedNoteId) =>
      go(
        selectedNoteId
          ? { view: "notes", selectedNoteId, editorMode: "edit" }
          : { selectedNoteId },
      ),
    openTarget: async (target) => {
      const note = findNoteByTitle(useNotesStore.getState().notes, target);
      if (note) return get().openNote(note.id);
      const title = wikiLinkBase(target);
      if (title) await get().newNote({ title });
    },
    openAttachment: (path) => {
      const wanted = decoded(path);
      const viewer = useNotesStore
        .getState()
        .attachments.find((attachment) => attachment.path === wanted);
      if (viewer) set({ viewer });
      else
        useNotesStore
          .getState()
          .report(new Error("Ese archivo ya no está en la bóveda."));
    },
    openCourse: (selectedCourseId) => go({ view: "courses", selectedCourseId }),
    newNote: async (input) => {
      if (!(await savePending())) return;
      const note = await useNotesStore.getState().createNote(input);
      if (!note) return;
      const { filter } = get();
      const stays =
        filter.kind === "folder" && filter.folderId === note.folderId;
      set({
        view: "notes",
        filter: stays ? filter : { kind: "all" },
        query: "",
        selectedNoteId: note.id,
        editorMode: "edit",
      });
    },
    openDaily: async () => {
      const daily = dailyNote();
      const existing = findNoteByTitle(
        useNotesStore.getState().notes,
        daily.title,
      );
      if (existing) await get().openNote(existing.id);
      else await get().newNote(daily);
    },
  };
});
