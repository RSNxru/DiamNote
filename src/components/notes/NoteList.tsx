import { useMemo, useState } from "react";
import { FileText, Paperclip, Search, Star, Trash2, Undo2 } from "lucide-react";
import { filterNotes } from "@/application/knowledge";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { noteDragType } from "@/components/navigation/FolderTree";
import type { Folder } from "@/domain/entities/folder";
import type { Note, NoteListFilter } from "@/domain/entities/note";
import { cleanExcerpt, formatDate } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

const filterTitle = (filter: NoteListFilter, folders: Folder[]): string => {
  switch (filter.kind) {
    case "all":
      return "Todas las notas";
    case "recent":
      return "Recientes";
    case "favorites":
      return "Favoritos";
    case "trash":
      return "Papelera";
    case "tag":
      return `#${filter.tag}`;
    case "folder":
      return (
        folders.find((folder) => folder.id === filter.folderId)?.name ??
        "Carpeta"
      );
  }
};

const eyebrow: Record<NoteListFilter["kind"], string> = {
  all: "Colección",
  recent: "Colección",
  favorites: "Colección",
  trash: "Colección",
  folder: "Carpeta",
  tag: "Etiqueta",
};

export function NoteList() {
  const allNotes = useNotesStore((state) => state.notes);
  const trash = useNotesStore((state) => state.trash);
  const folders = useNotesStore((state) => state.folders);
  const attachments = useNotesStore((state) => state.attachments);
  const isLoading = useNotesStore((state) => state.isLoading);
  const { restoreNote, deleteNote } = useNotesStore.getState();
  const filter = useUiStore((state) => state.filter);
  const query = useUiStore((state) => state.query);
  const selectedId = useUiStore((state) => state.selectedNoteId);
  const { setQuery, openNote } = useUiStore.getState();
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [emptying, setEmptying] = useState(false);
  const isTrash = filter.kind === "trash";
  const notes = useMemo(
    () => filterNotes({ notes: allNotes, trash, folders }, filter, query),
    [allNotes, trash, folders, filter, query],
  );
  const withFiles = useMemo(
    () => new Set(attachments.map((attachment) => attachment.ownerId)),
    [attachments],
  );
  const title = filterTitle(filter, folders);

  return (
    <section className="note-list-panel" aria-label={title}>
      <header className="note-list-header">
        <div className="min-w-0">
          <p className="eyebrow">{eyebrow[filter.kind]}</p>
          <h1 className="truncate">{title}</h1>
        </div>
        <span className="count-badge">{notes.length}</span>
      </header>
      <label className="search-field">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Buscar notas</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar título, texto o etiqueta"
        />
      </label>
      {isTrash && trash.length > 0 && (
        <button
          className="ghost-button danger-hover mx-3 mb-2"
          type="button"
          onClick={() => setEmptying(true)}
        >
          <Trash2 size={15} /> Vaciar papelera
        </button>
      )}
      <div className="note-list" aria-live="polite">
        {isLoading ? (
          <div className="list-empty">
            <span className="loading-diamond" /> Cargando tu conocimiento…
          </div>
        ) : notes.length === 0 ? (
          <div className="list-empty">
            <FileText size={28} strokeWidth={1.4} />
            <strong>No hay notas aquí</strong>
            <span>
              {query
                ? "Prueba con otra búsqueda."
                : isTrash
                  ? "La papelera está vacía."
                  : "Crea una nota para comenzar."}
            </span>
          </div>
        ) : (
          notes.map((note) => (
            <article
              key={note.id}
              className={`note-card ${selectedId === note.id ? "selected" : ""}`}
              draggable={!isTrash}
              onDragStart={(event) => {
                event.dataTransfer.setData(noteDragType, note.id);
                event.dataTransfer.effectAllowed = "move";
              }}
            >
              <button
                type="button"
                className="note-card-main"
                aria-current={selectedId === note.id}
                onClick={() => {
                  if (note.id !== selectedId) void openNote(note.id);
                }}
                disabled={isTrash}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <FileText size={15} className="shrink-0 text-accent" />
                  <strong className="truncate">{note.title}</strong>
                  {note.isFavorite && (
                    <Star
                      size={13}
                      fill="currentColor"
                      className="shrink-0 text-amber-500"
                      aria-label="Favorita"
                    />
                  )}
                  {withFiles.has(note.id) && (
                    <Paperclip
                      size={13}
                      className="shrink-0 text-muted"
                      aria-label="Tiene archivos"
                    />
                  )}
                </span>
                <span className="note-excerpt">
                  {cleanExcerpt(note.excerpt) ||
                    "Nota nueva, lista para escribir."}
                </span>
                <span className="note-card-meta">
                  <time dateTime={note.updatedAt}>
                    {formatDate(note.updatedAt)}
                  </time>
                  {note.tags.slice(0, 2).map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </span>
              </button>
              {isTrash && (
                <div className="trash-actions">
                  <button
                    type="button"
                    onClick={() => void restoreNote(note.id)}
                  >
                    <Undo2 size={14} /> Restaurar
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => setDeleting(note)}
                  >
                    <Trash2 size={14} /> Eliminar
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>
      {deleting && (
        <ConfirmModal
          title="Eliminar definitivamente"
          confirmLabel="Eliminar para siempre"
          onClose={() => setDeleting(null)}
          onConfirm={() => deleteNote(deleting.id)}
        >
          Se eliminará <strong className="text-ink">{deleting.title}</strong>,
          su archivo Markdown y sus adjuntos. No se puede deshacer.
        </ConfirmModal>
      )}
      {emptying && (
        <ConfirmModal
          title="Vaciar papelera"
          confirmLabel={`Eliminar ${trash.length} para siempre`}
          onClose={() => setEmptying(false)}
          onConfirm={async () => {
            for (const note of trash) await deleteNote(note.id);
          }}
        >
          Se eliminarán todas las notas de la papelera con sus archivos. No se
          puede deshacer.
        </ConfirmModal>
      )}
    </section>
  );
}
