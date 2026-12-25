import {
  AudioLines,
  Clapperboard,
  File,
  FileImage,
  FileText,
  FileType2,
  NotebookText,
} from "lucide-react";
import {
  attachmentKind,
  type Attachment,
  type AttachmentKind,
} from "@/domain/entities/attachment";
import { formatBytes, formatDay } from "@/lib/format";
import { attachmentRepository } from "@/lib/repositories";
import { useUiStore } from "@/stores/ui-store";

const icons: Record<AttachmentKind, typeof File> = {
  image: FileImage,
  pdf: FileType2,
  audio: AudioLines,
  video: Clapperboard,
  text: FileText,
  document: NotebookText,
  other: File,
};

export function AttachmentCard({
  attachment,
  owner,
}: {
  attachment: Attachment;
  owner?: string | undefined;
}) {
  const kind = attachmentKind(attachment);
  const Icon = icons[kind];
  return (
    <button
      type="button"
      className="file-card"
      onClick={() => useUiStore.getState().setViewer(attachment)}
    >
      <span className="file-thumb" data-kind={kind}>
        {kind === "image" ? (
          <img
            src={attachmentRepository.url(attachment.path)}
            alt=""
            loading="lazy"
          />
        ) : (
          <Icon size={30} strokeWidth={1.4} />
        )}
      </span>
      <strong title={attachment.fileName}>{attachment.fileName}</strong>
      <small>
        {formatBytes(attachment.size)} · {formatDay(attachment.createdAt)}
      </small>
      {owner && <small className="truncate">{owner}</small>}
    </button>
  );
}
