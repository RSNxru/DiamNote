import { z } from "zod";

export const attachmentSchema = z.object({
  id: z.string(),
  ownerId: z.string(),
  ownerKind: z.enum(["note", "course"]),
  fileName: z.string(),
  path: z.string().startsWith("/assets/"),
  mimeType: z.string(),
  size: z.number(),
  hasText: z.boolean(),
  createdAt: z.string(),
});

export type Attachment = z.infer<typeof attachmentSchema>;
export type AttachmentOwner = { kind: "note" | "course"; id: string };
export type AttachmentKind =
  "image" | "pdf" | "audio" | "video" | "text" | "document" | "other";

export const maximumAttachmentBytes = 100 * 1024 * 1024;

export const attachmentKindLabel: Record<AttachmentKind, string> = {
  image: "Imágenes",
  pdf: "PDF",
  audio: "Audio",
  video: "Video",
  text: "Texto",
  document: "Documentos",
  other: "Otros",
};

const documentExtensions =
  /\.(docx?|pptx?|xlsx?|odt|ods|odp|rtf|epub|pages|key|numbers)$/i;

export const attachmentKind = ({
  mimeType,
  fileName,
}: Pick<Attachment, "mimeType" | "fileName">): AttachmentKind => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("video/")) return "video";
  if (documentExtensions.test(fileName)) return "document";
  if (mimeType.startsWith("text/") || /json|xml|javascript/.test(mimeType))
    return "text";
  return "other";
};

/** Markdown con el que una nota muestra o enlaza el archivo. */
export const attachmentMarkdown = (attachment: Attachment): string => {
  const label = attachment.fileName.replace(/[[\]\\]/g, "");
  return attachmentKind(attachment) === "image"
    ? `![${label.replace(/\.[^.]+$/, "")}](${attachment.path})`
    : `[${label}](${attachment.path})`;
};
