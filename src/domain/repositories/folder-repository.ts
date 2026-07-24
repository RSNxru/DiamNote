import type { CreateFolderInput, Folder } from "@/domain/entities/folder";

export interface FolderRepository {
  create(input: CreateFolderInput): Promise<Folder>;
  listTree(): Promise<Folder[]>;
  rename(id: string, name: string): Promise<Folder>;
  move(id: string, parentId: string | null): Promise<Folder>;
}
