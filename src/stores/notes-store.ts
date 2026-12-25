import { create } from "zustand";
import {
  normalizeCreateNote,
  normalizeUpdateNote,
  validateFolderInput,
} from "@/application/services";
import {
  maximumAttachmentBytes,
  type Attachment,
  type AttachmentOwner,
} from "@/domain/entities/attachment";
import type { Course } from "@/domain/entities/course";
import type { CreateFolderInput, Folder } from "@/domain/entities/folder";
import type {
  CreateNoteInput,
  Note,
  NoteLink,
  UpdateNoteInput,
} from "@/domain/entities/note";
import { DomainError, errorMessage } from "@/domain/errors/domain-error";
import { extractPdfText } from "@/lib/pdf-text";
import {
  attachmentRepository,
  courseRepository,
  folderRepository,
  noteRepository,
} from "@/lib/repositories";

/** Toda la biblioteca en memoria; las vistas filtran sobre esto. */
type Library = {
  notes: Note[];
  trash: Note[];
  folders: Folder[];
  links: NoteLink[];
  attachments: Attachment[];
  courses: Course[];
};

type NotesState = Library & {
  isLoading: boolean;
  error: string | null;
  notice: string | null;
  refresh: () => Promise<void>;
  /** Extrae el texto de los PDF que llegaron por importación o sincronización. */
  indexPendingPdfs: () => Promise<void>;
  createNote: (input?: CreateNoteInput) => Promise<Note | null>;
  updateNote: (id: string, input: UpdateNoteInput) => Promise<Note>;
  setTags: (id: string, tags: string[]) => Promise<void>;
  moveNote: (id: string, folderId: string | null) => Promise<void>;
  toggleFavorite: (note: Note) => Promise<void>;
  trashNote: (id: string) => Promise<boolean>;
  restoreNote: (id: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  createFolder: (input: CreateFolderInput) => Promise<Folder | null>;
  renameFolder: (id: string, name: string) => Promise<boolean>;
  moveFolder: (id: string, parentId: string | null) => Promise<boolean>;
  deleteFolder: (id: string) => Promise<boolean>;
  createCourse: (title: string) => Promise<Course | null>;
  updateCourse: (course: Course) => Promise<Course | null>;
  deleteCourse: (id: string) => Promise<boolean>;
  addAttachments: (
    owner: AttachmentOwner,
    files: File[],
  ) => Promise<Attachment[]>;
  deleteAttachment: (id: string) => Promise<void>;
  report: (error: unknown) => void;
  notify: (notice: string | null) => void;
  clearError: () => void;
};

const byDate = (notes: Note[]): Note[] =>
  [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

const replaceNote = (notes: Note[], note: Note): Note[] =>
  byDate(notes.map((current) => (current.id === note.id ? note : current)));

const loadLibrary = async (): Promise<Library> => {
  const [notes, trash, folders, links, attachments, courses] =
    await Promise.all([
      noteRepository.list("all"),
      noteRepository.list("trash"),
      folderRepository.list(),
      noteRepository.links(),
      attachmentRepository.list(),
      courseRepository.list(),
    ]);
  return { notes, trash, folders, links, attachments, courses };
};

export const useNotesStore = create<NotesState>((set, get) => {
  /** Ejecuta un cambio y muestra el error en pantalla si falla. */
  const attempt = async <T>(action: () => Promise<T>): Promise<T | null> => {
    try {
      const result = await action();
      set({ error: null });
      return result;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  };
  const reload = async () => set(await loadLibrary());
  let courseQueue: Promise<void> = Promise.resolve();
  const done = async (action: () => Promise<unknown>): Promise<boolean> =>
    (await attempt(async () => {
      await action();
      await reload();
      return true;
    })) ?? false;

  return {
    notes: [],
    trash: [],
    folders: [],
    links: [],
    attachments: [],
    courses: [],
    isLoading: true,
    error: null,
    notice: null,

    refresh: async () => {
      await attempt(reload);
      set({ isLoading: false });
    },

    indexPendingPdfs: async () => {
      const pending = get().attachments.filter(
        (item) => item.mimeType === "application/pdf" && !item.hasText,
      );
      for (const attachment of pending) {
        try {
          const response = await fetch(
            attachmentRepository.url(attachment.path),
          );
          if (response.ok)
            await indexPdf(attachment, await response.arrayBuffer());
        } catch {
          return;
        }
      }
    },

    createNote: (input = {}) =>
      attempt(async () => {
        const note = await noteRepository.create(normalizeCreateNote(input));
        // Una nota nueva puede resolver enlaces que estaban esperando su título.
        const links = await noteRepository.links();
        set((state) => ({ notes: byDate([note, ...state.notes]), links }));
        return note;
      }),

    updateNote: async (id, input) => {
      const previous = get().notes.find((note) => note.id === id);
      const note = await noteRepository.update(id, normalizeUpdateNote(input));
      if (previous && previous.title !== note.title) {
        // Al renombrar, el motor también corrige los enlaces de otras notas.
        await reload();
      } else {
        const links = await noteRepository.links();
        set((state) => ({
          notes: replaceNote(state.notes, note),
          links,
          error: null,
        }));
      }
      return note;
    },

    setTags: async (id, tags) => {
      await attempt(async () => {
        const note = await noteRepository.setTags(id, tags);
        set((state) => ({ notes: replaceNote(state.notes, note) }));
      });
    },

    moveNote: async (id, folderId) => {
      await attempt(async () => {
        const note = await noteRepository.move(id, folderId);
        set((state) => ({ notes: replaceNote(state.notes, note) }));
      });
    },

    toggleFavorite: async (note) => {
      await attempt(async () => {
        const updated = await noteRepository.setFavorite(
          note.id,
          !note.isFavorite,
        );
        set((state) => ({ notes: replaceNote(state.notes, updated) }));
      });
    },

    trashNote: (id) => done(() => noteRepository.moveToTrash(id)),
    restoreNote: async (id) => {
      await done(() => noteRepository.restore(id));
    },
    deleteNote: async (id) => {
      await done(() => noteRepository.deletePermanently(id));
    },

    createFolder: (input) =>
      attempt(async () => {
        const folder = await folderRepository.create(
          validateFolderInput(input),
        );
        set({ folders: await folderRepository.list() });
        return folder;
      }),
    renameFolder: (id, name) =>
      done(() =>
        folderRepository.rename(id, validateFolderInput({ name }).name),
      ),
    moveFolder: (id, parentId) =>
      done(() => folderRepository.move(id, parentId)),
    deleteFolder: (id) => done(() => folderRepository.delete(id)),

    createCourse: (title) =>
      attempt(async () => {
        const course = await courseRepository.create(title);
        await reload();
        return course;
      }),
    // Se ve al instante y se guarda en orden, para que dos clics seguidos no se pisen.
    updateCourse: (course) => {
      const replace = (next: Course) =>
        set((state) => ({
          courses: state.courses.map((current) =>
            current.id === next.id ? next : current,
          ),
        }));
      replace(course);
      const saved = courseQueue.then(() =>
        attempt(() => {
          // El cambio anterior de la cola ya dejó aquí su fecha de modificación.
          const current = get().courses.find((item) => item.id === course.id);
          return courseRepository.update({
            ...course,
            updatedAt: current?.updatedAt ?? course.updatedAt,
          });
        }),
      );
      courseQueue = saved.then(async (updated) => {
        if (!updated) {
          const { error } = get();
          await attempt(reload);
          set({ error });
        } else {
          const current = get().courses.find((item) => item.id === course.id);
          replace(
            current === course || !current
              ? updated
              : { ...current, updatedAt: updated.updatedAt },
          );
        }
      });
      return saved;
    },
    deleteCourse: (id) => done(() => courseRepository.delete(id)),

    addAttachments: async (owner, files) => {
      const saved: Attachment[] = [];
      for (const file of files) {
        const attachment = await attempt(async () => {
          if (file.size > maximumAttachmentBytes)
            throw new DomainError(
              "FILE_TOO_LARGE",
              `“${file.name}” supera el límite de 100 MB.`,
            );
          return attachmentRepository.save(owner, file);
        });
        if (!attachment) break;
        saved.push(attachment);
        if (attachment.mimeType === "application/pdf")
          void file.arrayBuffer().then((data) => indexPdf(attachment, data));
      }
      if (saved.length)
        set((state) => ({ attachments: [...saved, ...state.attachments] }));
      return saved;
    },
    deleteAttachment: async (id) => {
      await attempt(async () => {
        await attachmentRepository.delete(id);
        set((state) => ({
          attachments: state.attachments.filter((item) => item.id !== id),
        }));
      });
    },

    report: (error) => set({ error: errorMessage(error) }),
    notify: (notice) => set({ notice }),
    clearError: () => set({ error: null }),
  };

  /** El PDF ya quedó guardado; su texto se agrega después para buscarlo. */
  async function indexPdf(attachment: Attachment, data: ArrayBuffer) {
    try {
      // Escaneado o protegido: queda vacío para no volver a intentarlo cada vez.
      const text = await extractPdfText(data).catch(() => "");
      await attachmentRepository.setText(attachment.id, text);
      set((state) => ({
        attachments: state.attachments.map((item) =>
          item.id === attachment.id ? { ...item, hasText: true } : item,
        ),
      }));
    } catch {
      // El PDF se puede ver igual, solo que sin búsqueda.
    }
  }
});
