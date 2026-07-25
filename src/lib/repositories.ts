import { TauriAttachmentRepository } from "@/infrastructure/tauri/tauri-attachment-repository";
import { TauriFolderRepository } from "@/infrastructure/tauri/tauri-folder-repository";
import { TauriNoteRepository } from "@/infrastructure/tauri/tauri-note-repository";
import { TauriSettingsRepository } from "@/infrastructure/tauri/tauri-settings-repository";

export const attachmentRepository = new TauriAttachmentRepository();
export const noteRepository = new TauriNoteRepository();
export const folderRepository = new TauriFolderRepository();
export const settingsRepository = new TauriSettingsRepository();
