import { useEffect, useState } from "react";
import {
  ExternalLink,
  FileQuestion,
  FileText,
  FolderOpen,
  GraduationCap,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { attachmentKind, type Attachment } from "@/domain/entities/attachment";
import { formatBytes, formatDate } from "@/lib/format";
import { attachmentRepository } from "@/lib/repositories";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

const maximumTextPreview = 200_000;

function TextPreview({ url }: { url: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void fetch(url)
      .then((response) =>
        response.ok ? response.text() : Promise.reject(new Error()),
      )
      .then((value) => active && setText(value.slice(0, maximumTextPreview)))
      .catch(() => active && setText("No se pudo leer el archivo."));
    return () => {
      active = false;
    };
  }, [url]);
  return <pre className="viewer-text">{text ?? "Cargando…"}</pre>;
}

function Preview({ attachment }: { attachment: Attachment }) {
  const url = attachmentRepository.url(attachment.path);
  switch (attachmentKind(attachment)) {
    case "image":
      return <img src={url} alt={attachment.fileName} />;
    case "pdf":
      return <iframe src={url} title={attachment.fileName} />;
    case "audio":
      return <audio src={url} controls />;
    case "video":
      return <video src={url} controls />;
    case "text":
      return <TextPreview url={url} />;
    default:
      return (
        <div className="viewer-empty">
          <FileQuestion size={40} strokeWidth={1.3} />
          <p>
            Diamnote guarda este archivo, pero no puede mostrarlo. Ábrelo con su
            programa.
          </p>
        </div>
      );
  }
}

export function AttachmentViewer({ attachment }: { attachment: Attachment }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const note = useNotesStore((state) =>
    state.notes.find((item) => item.id === attachment.ownerId),
  );
  const course = useNotesStore((state) =>
    state.courses.find((item) => item.id === attachment.ownerId),
  );
  const { report, deleteAttachment } = useNotesStore.getState();
  const { setViewer, openNote, openCourse } = useUiStore.getState();
  const close = () => setViewer(null);

  return (
    <Modal
      wide
      title={attachment.fileName}
      onClose={close}
      footer={
        isDeleting ? (
          <>
            <p className="mr-auto text-sm text-danger">
              Se borrará el archivo para siempre. Las notas que lo muestran
              conservarán su texto.
            </p>
            <button
              className="ghost-button"
              type="button"
              onClick={() => setIsDeleting(false)}
            >
              Cancelar
            </button>
            <button
              className="danger-button"
              type="button"
              onClick={async () => {
                await deleteAttachment(attachment.id);
                close();
              }}
            >
              Eliminar archivo
            </button>
          </>
        ) : (
          <>
            <button
              className="ghost-button danger-hover mr-auto"
              type="button"
              onClick={() => setIsDeleting(true)}
            >
              <Trash2 size={15} /> Eliminar
            </button>
            {note && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  close();
                  void openNote(note.id);
                }}
              >
                <FileText size={15} /> Ir a la nota
              </button>
            )}
            {course && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  close();
                  void openCourse(course.id);
                }}
              >
                <GraduationCap size={15} /> Ir al curso
              </button>
            )}
            <button
              className="secondary-button"
              type="button"
              onClick={() =>
                void attachmentRepository.reveal(attachment.path).catch(report)
              }
            >
              <FolderOpen size={15} /> Mostrar en carpeta
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() =>
                void attachmentRepository.open(attachment.path).catch(report)
              }
            >
              <ExternalLink size={15} /> Abrir
            </button>
          </>
        )
      }
    >
      <div className="viewer">
        <Preview attachment={attachment} />
      </div>
      <p className="mt-3 text-xs text-muted">
        {formatBytes(attachment.size)} · {formatDate(attachment.createdAt)}
        {note && ` · En “${note.title}”`}
        {course && ` · En el curso “${course.title}”`}
      </p>
    </Modal>
  );
}
