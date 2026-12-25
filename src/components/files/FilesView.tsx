import { useMemo, useRef, useState } from "react";
import { Paperclip, Search, Upload } from "lucide-react";
import { plain } from "@/application/knowledge";
import { AttachmentCard } from "@/components/files/AttachmentCard";
import {
  attachmentKind,
  attachmentKindLabel,
  attachmentMarkdown,
  type AttachmentKind,
} from "@/domain/entities/attachment";
import { formatDay } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";

export function FilesView() {
  const attachments = useNotesStore((state) => state.attachments);
  const notes = useNotesStore((state) => state.notes);
  const courses = useNotesStore((state) => state.courses);
  const [kind, setKind] = useState<AttachmentKind | null>(null);
  const [query, setQuery] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const owners = useMemo(
    () => new Map([...notes, ...courses].map((item) => [item.id, item.title])),
    [courses, notes],
  );
  const kinds = useMemo(
    () => [...new Set(attachments.map(attachmentKind))],
    [attachments],
  );
  const words = plain(query).split(/\s+/).filter(Boolean);
  const visible = attachments.filter((item) => {
    if (kind && attachmentKind(item) !== kind) return false;
    const text = plain(`${item.fileName} ${owners.get(item.ownerId) ?? ""}`);
    return words.every((word) => text.includes(word));
  });

  /** Todo archivo vive en una nota, así también entra en las conexiones y la búsqueda. */
  const upload = async (files: File[]) => {
    const [first] = files;
    if (!first) return;
    setIsUploading(true);
    try {
      const { createNote, addAttachments, updateNote, report } =
        useNotesStore.getState();
      const note = await createNote({
        title:
          files.length === 1
            ? first.name.replace(/\.[^.]+$/, "")
            : `Archivos del ${formatDay(new Date().toISOString())}`,
      });
      if (!note) return;
      const saved = await addAttachments({ kind: "note", id: note.id }, files);
      await updateNote(note.id, {
        title: note.title,
        content: saved.map(attachmentMarkdown).join("\n\n"),
        expectedUpdatedAt: note.updatedAt,
      }).catch(report);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section
      className={`page-view ${isDragging ? "is-dragging" : ""}`}
      aria-label="Archivos"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.target === event.currentTarget) setIsDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        setIsDragging(false);
        void upload([...event.dataTransfer.files]);
      }}
    >
      <header className="page-header">
        <div>
          <p className="eyebrow">Biblioteca</p>
          <h1>Archivos</h1>
          <p>
            PDF, documentos, imágenes, audio, video o lo que necesites. Cada
            archivo queda guardado dentro de una nota o un curso.
          </p>
        </div>
        <button
          className="primary-button"
          type="button"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={17} /> {isUploading ? "Subiendo…" : "Subir archivos"}
        </button>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          multiple
          tabIndex={-1}
          aria-label="Seleccionar archivos"
          onChange={(event) => {
            void upload([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </header>
      {attachments.length > 0 && (
        <div className="page-tools">
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar archivos</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por nombre o nota"
            />
          </label>
          <div className="chip-row" role="group" aria-label="Tipo de archivo">
            <button
              type="button"
              className={`tag-chip ${kind === null ? "active" : ""}`}
              aria-pressed={kind === null}
              onClick={() => setKind(null)}
            >
              Todos <small>{attachments.length}</small>
            </button>
            {kinds.map((item) => (
              <button
                key={item}
                type="button"
                className={`tag-chip ${kind === item ? "active" : ""}`}
                aria-pressed={kind === item}
                onClick={() => setKind(item)}
              >
                {attachmentKindLabel[item]}
              </button>
            ))}
          </div>
        </div>
      )}
      {visible.length ? (
        <div className="file-grid">
          {visible.map((attachment) => (
            <AttachmentCard
              key={attachment.id}
              attachment={attachment}
              owner={owners.get(attachment.ownerId)}
            />
          ))}
        </div>
      ) : (
        <div className="list-empty">
          <Paperclip size={30} strokeWidth={1.4} />
          <strong>
            {attachments.length ? "Nada coincide" : "Todavía no hay archivos"}
          </strong>
          <span>
            {attachments.length
              ? "Prueba con otro nombre o tipo."
              : "Arrastra archivos aquí, o suéltalos dentro de una nota."}
          </span>
        </div>
      )}
    </section>
  );
}
