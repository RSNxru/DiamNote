import { FileText, Search, Star, Trash2, Undo2 } from "lucide-react";
import type { Note, NoteListFilter } from "@/domain/entities/note";
import { formatDate } from "@/lib/format";

type NoteListProps = {
  notes: Note[];
  selectedId: string | null;
  filter: NoteListFilter;
  query: string;
  isLoading: boolean;
  onSearch: (query: string) => void;
  onSelect: (note: Note) => void;
  onRestore: (id: string) => void;
  onDelete: (note: Note) => void;
};

const titles: Record<NoteListFilter, string> = {
  all: "Todas las notas",
  recent: "Recientes",
  favorites: "Favoritos",
  trash: "Papelera",
};

export function NoteList({
  notes,
  selectedId,
  filter,
  query,
  isLoading,
  onSearch,
  onSelect,
  onRestore,
  onDelete,
}: NoteListProps) {
  return (
    <section className="note-list-panel" aria-label={titles[filter]}>
      <header className="note-list-header">
        <div>
          <p className="eyebrow">Colección</p>
          <h1>{titles[filter]}</h1>
        </div>
        <span className="count-badge">{notes.length}</span>
      </header>
      <label className="search-field">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Buscar notas</span>
        <input
          value={query}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Buscar título o contenido"
        />
      </label>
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
                : filter === "trash"
                  ? "La papelera está vacía."
                  : "Crea una nota para comenzar."}
            </span>
          </div>
        ) : (
          notes.map((note) => (
            <article
              key={note.id}
              className={`note-card ${selectedId === note.id ? "selected" : ""}`}
            >
              <button
                type="button"
                className="note-card-main"
                onClick={() => {
                  if (filter !== "trash") onSelect(note);
                }}
                disabled={filter === "trash"}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <FileText size={15} className="shrink-0 text-accent" />
                  <strong className="truncate">{note.title}</strong>
                  {note.isFavorite && (
                    <Star
                      size={13}
                      fill="currentColor"
                      className="shrink-0 text-amber-500"
                    />
                  )}
                </span>
                <span className="note-excerpt">
                  {note.excerpt ?? "Nota nueva, lista para escribir."}
                </span>
                <time dateTime={note.updatedAt}>
                  {formatDate(note.updatedAt)}
                </time>
              </button>
              {filter === "trash" && (
                <div className="trash-actions">
                  <button type="button" onClick={() => onRestore(note.id)}>
                    <Undo2 size={14} /> Restaurar
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => onDelete(note)}
                  >
                    <Trash2 size={14} /> Eliminar
                  </button>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
