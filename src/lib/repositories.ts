import { Channel, convertFileSrc, isTauri } from "@tauri-apps/api/core";
import type { AiEvent, AiRequest } from "@/domain/entities/ai";
import {
  attachmentSchema,
  type Attachment,
  type AttachmentOwner,
} from "@/domain/entities/attachment";
import { courseSchema, type Course } from "@/domain/entities/course";
import {
  folderSchema,
  type CreateFolderInput,
  type Folder,
} from "@/domain/entities/folder";
import type { GraphPosition } from "@/domain/entities/knowledge-graph";
import {
  noteLinkSchema,
  noteSchema,
  searchHitSchema,
  type CreateNoteInput,
  type Note,
  type NoteLink,
  type SearchHit,
  type UpdateNoteInput,
} from "@/domain/entities/note";
import {
  backupOverviewSchema,
  importReportSchema,
  storageInfoSchema,
  syncReportSchema,
  type BackupOverview,
  type ImportReport,
  type StorageInfo,
  type SyncReport,
} from "@/domain/entities/vault";
import { invokeNative } from "@/infrastructure/tauri/invoke";

const decodePath = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const note = async (value: Promise<unknown>): Promise<Note> =>
  noteSchema.parse(await value);

export const noteRepository = {
  list: async (filter: "all" | "trash" = "all"): Promise<Note[]> =>
    noteSchema.array().parse(await invokeNative("list_notes", { filter })),
  create: (input: CreateNoteInput) =>
    note(invokeNative("create_note", { input })),
  update: (noteId: string, input: UpdateNoteInput) =>
    note(invokeNative("update_note", { noteId, input })),
  setTags: (noteId: string, tags: string[]) =>
    note(invokeNative("set_note_tags", { noteId, tags })),
  move: (noteId: string, folderId: string | null) =>
    note(invokeNative("move_note", { noteId, folderId })),
  setFavorite: (noteId: string, isFavorite: boolean) =>
    note(invokeNative("set_note_favorite", { noteId, isFavorite })),
  moveToTrash: (noteId: string): Promise<void> =>
    invokeNative("move_note_to_trash", { noteId }),
  restore: (noteId: string): Promise<void> =>
    invokeNative("restore_note", { noteId }),
  deletePermanently: (noteId: string): Promise<void> =>
    invokeNative("delete_note_permanently", { noteId }),
  links: async (): Promise<NoteLink[]> =>
    noteLinkSchema.array().parse(await invokeNative("list_links")),
  search: async (query: string): Promise<SearchHit[]> =>
    searchHitSchema.array().parse(await invokeNative("search", { query })),
};

const folder = async (value: Promise<unknown>): Promise<Folder> =>
  folderSchema.parse(await value);

export const folderRepository = {
  list: async (): Promise<Folder[]> =>
    folderSchema.array().parse(await invokeNative("list_folders")),
  create: (input: CreateFolderInput) =>
    folder(invokeNative("create_folder", { input })),
  rename: (folderId: string, name: string) =>
    folder(invokeNative("rename_folder", { folderId, name })),
  move: (folderId: string, parentId: string | null) =>
    folder(invokeNative("move_folder", { folderId, parentId })),
  /** Devuelve cuántas notas pasaron a la papelera. */
  delete: (folderId: string): Promise<number> =>
    invokeNative("delete_folder", { folderId }),
};

export const courseRepository = {
  list: async (): Promise<Course[]> =>
    courseSchema.array().parse(await invokeNative("list_courses")),
  create: async (title: string): Promise<Course> =>
    courseSchema.parse(await invokeNative("create_course", { title })),
  update: async (course: Course): Promise<Course> =>
    courseSchema.parse(await invokeNative("update_course", { course })),
  delete: (courseId: string): Promise<void> =>
    invokeNative("delete_course", { courseId }),
};

export const attachmentRepository = {
  list: async (): Promise<Attachment[]> =>
    attachmentSchema.array().parse(await invokeNative("list_attachments")),
  save: async (owner: AttachmentOwner, file: File): Promise<Attachment> =>
    attachmentSchema.parse(
      await invokeNative(
        "save_attachment",
        new Uint8Array(await file.arrayBuffer()),
        {
          headers: {
            "x-owner-kind": owner.kind,
            "x-owner-id": owner.id,
            "x-file-name": encodeURIComponent(file.name),
          },
        },
      ),
    ),
  setText: (attachmentId: string, text: string): Promise<void> =>
    invokeNative("set_attachment_text", { attachmentId, text }),
  delete: (attachmentId: string): Promise<void> =>
    invokeNative("delete_attachment", { attachmentId }),
  open: (path: string): Promise<void> =>
    invokeNative("open_attachment", { path: decodePath(path) }),
  reveal: (path: string): Promise<void> =>
    invokeNative("reveal_attachment", { path: decodePath(path) }),
  /** Dirección que la ventana puede mostrar para una referencia `/assets/…`. */
  url: (path: string): string =>
    (isTauri() ? convertFileSrc("", "vault") : "/") +
    path
      .replace(/^\//, "")
      .split("/")
      .map((part) => encodeURIComponent(decodePath(part)))
      .join("/"),
};

export const vaultRepository = {
  initialize: async (): Promise<StorageInfo> =>
    storageInfoSchema.parse(await invokeNative("initialize_app")),
  sync: async (): Promise<SyncReport> =>
    syncReportSchema.parse(await invokeNative("sync_vault")),
  reveal: (): Promise<void> => invokeNative("reveal_vault"),
  openExternal: (url: string): Promise<void> =>
    invokeNative("open_external", { url }),
  /** `null` cuando se cierra el selector sin elegir carpeta. */
  importFolder: async (): Promise<ImportReport | null> =>
    importReportSchema.nullable().parse(await invokeNative("import_folder")),
  backups: async (): Promise<BackupOverview> =>
    backupOverviewSchema.parse(await invokeNative("list_backups")),
  createBackup: (): Promise<void> => invokeNative("create_backup"),
  chooseBackupFolder: async (useDefault: boolean): Promise<BackupOverview> =>
    backupOverviewSchema.parse(
      await invokeNative("choose_backup_folder", { useDefault }),
    ),
  restoreBackup: (fileName: string | null): Promise<boolean> =>
    invokeNative("restore_backup", { fileName }),
};

export const aiRepository = {
  hasKey: (): Promise<boolean> => invokeNative("has_ai_key"),
  setKey: (key: string): Promise<void> => invokeNative("set_ai_key", { key }),
  deleteKey: (): Promise<void> => invokeNative("delete_ai_key"),
  testKey: (): Promise<void> => invokeNative("test_ai_key"),
  ask: (input: AiRequest, onEvent: (event: AiEvent) => void): Promise<void> =>
    invokeNative("ask_ai", { input, onEvent: new Channel(onEvent) }),
  cancel: (requestId: string): Promise<void> =>
    invokeNative("cancel_ai", { requestId }),
};

export const settingsRepository = {
  get: <T>(key: string): Promise<T | null> =>
    invokeNative("get_setting", { key }),
  set: (key: string, value: unknown): Promise<void> =>
    invokeNative("set_setting", { key, value }),
};

export const graphRepository = {
  positions: (): Promise<GraphPosition[]> =>
    invokeNative("list_graph_positions"),
  savePositions: (positions: GraphPosition[]): Promise<void> =>
    invokeNative("save_graph_positions", { positions }),
};
