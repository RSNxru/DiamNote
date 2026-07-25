import {
  imageAttachmentSchema,
  type AttachmentRepository,
  type ImageAttachment,
  type SaveImageInput,
} from "@/domain/repositories/attachment-repository";
import { invokeNative } from "@/infrastructure/tauri/invoke";

export class TauriAttachmentRepository implements AttachmentRepository {
  async saveImage(
    noteId: string,
    input: SaveImageInput,
  ): Promise<ImageAttachment> {
    return imageAttachmentSchema.parse(
      await invokeNative("save_note_image", { noteId, input }),
    );
  }

  async readImage(markdownPath: string): Promise<string> {
    return invokeNative<string>("read_note_image", { markdownPath });
  }
}
