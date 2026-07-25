import { z } from "zod";

export const imageAttachmentSchema = z.object({
  markdownPath: z.string().startsWith("/assets/"),
  mimeType: z.enum(["image/png", "image/jpeg", "image/gif", "image/webp"]),
});

export type ImageAttachment = z.infer<typeof imageAttachmentSchema>;

export type SaveImageInput = {
  fileName: string;
  mimeType: string;
  bytes: number[];
};

export interface AttachmentRepository {
  saveImage(noteId: string, input: SaveImageInput): Promise<ImageAttachment>;
  readImage(markdownPath: string): Promise<string>;
}
