import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleDashed,
  FileText,
  Info,
  Paperclip,
  Quote,
  Tag,
  X,
} from "lucide-react";
import {
  folderPath,
  titleKey,
  unlinkedMentions,
} from "@/application/knowledge";
import type { Note } from "@/domain/entities/note";
import { countWords, formatBytes, formatDate } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";
import { savePending, useUiStore } from "@/stores/ui-store";

export function NoteInfo({ note }: { note: Note }) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const links = useNotesStore((state) => state.links);
  const attachments = useNotesStore((state) => state.attachments);
  const { setTags, moveNote } = useNotesStore.getState();
  const { openNote, openTarget, setViewer, setFilter } = useUiStore.getState();
  const [tag, setTag] = useState("");

  const outgoing = useMemo(() => {
    const seen = new Map<string, { title: string; id: string | null }>();
    for (const link of links) {
      if (link.sourceId !== note.id || link.targetId === note.id) continue;
      const target = notes.find((item) => item.id === link.targetId);
      seen.set(link.targetId ?? titleKey(link.target), {
        title: target?.title ?? link.target,
        id: target?.id ?? null,
      });
    }
    return [...seen.values()];
  }, [links, note.id, notes]);
  const incoming = useMemo(() => {
    const sources = new Set(
      links
        .filter((link) => link.targetId === note.id)
        .map((link) => link.sourceId),
    );
    return notes.filter((item) => sources.has(item.id) && item.id !== note.id);
  }, [links, note.id, notes]);
  const mentions = useMemo(
    () => unlinkedMentions(notes, links, note),
    [links, note, notes],
  );
  const files = attachments.filter((item) => item.ownerId === note.id);
  const isInline = (candidate: string) =>
    note.content.toLowerCase().includes(`#${candidate.toLowerCase()}`);

  const saveTags = async (tags: string[]) => {
    if (await savePending()) await setTags(note.id, tags);
  };

  const noteButton = (item: Note) => (
    <li key={item.id}>
      <button type="button" onClick={() => void openNote(item.id)}>
        <FileText size={14} /> <span className="truncate">{item.title}</span>
      </button>
    </li>
  );

  return (
    <aside className="info-panel" aria-label="Conexiones e información">
      <section>
        <h3>
          <Tag size={14} /> Etiquetas
        </h3>
        <div className="tag-editor">
          {note.tags.map((item) => (
            <span className="tag-chip" key={item}>
              <button
                type="button"
                onClick={() => void setFilter({ kind: "tag", tag: item })}
                title={`Ver notas con #${item}`}
              >
                #{item}
              </button>
              {!isInline(item) && (
                <button
                  type="button"
                  aria-label={`Quitar etiqueta ${item}`}
                  onClick={() =>
                    void saveTags(
                      note.tags.filter((candidate) => candidate !== item),
                    )
                  }
                >
                  <X size={12} />
                </button>
              )}
            </span>
          ))}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const next = tag.trim().replace(/^#/, "");
              if (!next) return;
              setTag("");
              void saveTags([...note.tags, next]);
            }}
          >
            <input
              value={tag}
              onChange={(event) => setTag(event.target.value)}
              placeholder="Agregar etiqueta"
              aria-label="Agregar etiqueta"
              maxLength={60}
            />
          </form>
        </div>
      </section>

      <section>
        <h3>
          <ArrowDownLeft size={14} /> La enlazan{" "}
          <small>{incoming.length}</small>
        </h3>
        {incoming.length ? (
          <ul className="link-list">{incoming.map(noteButton)}</ul>
        ) : (
          <p>
            Ninguna nota apunta aquí todavía. Escribe <code>[[</code> en otra
            nota para conectarla.
          </p>
        )}
      </section>

      {outgoing.length > 0 && (
        <section>
          <h3>
            <ArrowUpRight size={14} /> Enlaza a <small>{outgoing.length}</small>
          </h3>
          <ul className="link-list">
            {outgoing.map((item) => (
              <li key={item.id ?? item.title}>
                <button
                  type="button"
                  className={item.id ? "" : "is-missing"}
                  onClick={() => void openTarget(item.title)}
                  title={item.id ? item.title : "Crear esta nota"}
                >
                  {item.id ? (
                    <FileText size={14} />
                  ) : (
                    <CircleDashed size={14} />
                  )}
                  <span className="truncate">{item.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mentions.length > 0 && (
        <section>
          <h3>
            <Quote size={14} /> La mencionan sin enlazar{" "}
            <small>{mentions.length}</small>
          </h3>
          <ul className="link-list">{mentions.map(noteButton)}</ul>
        </section>
      )}

      {files.length > 0 && (
        <section>
          <h3>
            <Paperclip size={14} /> Archivos <small>{files.length}</small>
          </h3>
          <ul className="link-list">
            {files.map((file) => (
              <li key={file.id}>
                <button type="button" onClick={() => setViewer(file)}>
                  <Paperclip size={14} />
                  <span className="truncate">{file.fileName}</span>
                  <small>{formatBytes(file.size)}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3>
          <Info size={14} /> Detalles
        </h3>
        <dl className="info-list">
          <div>
            <dt>Carpeta</dt>
            <dd>
              <select
                value={note.folderId ?? ""}
                onChange={async (event) => {
                  const folderId = event.target.value || null;
                  if (await savePending()) await moveNote(note.id, folderId);
                }}
                aria-label="Mover nota a carpeta"
              >
                <option value="">Sin carpeta</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folderPath(folders, folder.id)}
                  </option>
                ))}
              </select>
            </dd>
          </div>
          <div>
            <dt>Creada</dt>
            <dd>{formatDate(note.createdAt)}</dd>
          </div>
          <div>
            <dt>Modificada</dt>
            <dd>{formatDate(note.updatedAt)}</dd>
          </div>
          <div>
            <dt>Extensión</dt>
            <dd>
              {countWords(note.content)} palabras · {note.content.length}{" "}
              caracteres
            </dd>
          </div>
          <div>
            <dt>Archivo</dt>
            <dd className="break-all font-mono text-[0.68rem]">
              notes/{note.relativePath}
            </dd>
          </div>
        </dl>
      </section>
    </aside>
  );
}
