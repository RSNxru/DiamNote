import {
  folderSchema,
  type CreateFolderInput,
  type Folder,
} from "@/domain/entities/folder";
import type { FolderRepository } from "@/domain/repositories/folder-repository";
import { invokeNative } from "@/infrastructure/tauri/invoke";

const parseFolder = (value: unknown): Folder => folderSchema.parse(value);

export class TauriFolderRepository implements FolderRepository {
  async create(input: CreateFolderInput): Promise<Folder> {
    return parseFolder(await invokeNative("create_folder", { input }));
  }

  async listTree(): Promise<Folder[]> {
    return folderSchema.array().parse(await invokeNative("list_folders"));
  }

  async rename(id: string, name: string): Promise<Folder> {
    return parseFolder(await invokeNative("rename_folder", { id, name }));
  }

  async move(id: string, parentId: string | null): Promise<Folder> {
    return parseFolder(await invokeNative("move_folder", { id, parentId }));
  }
}
