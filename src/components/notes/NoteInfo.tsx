import { Calendar, FileText, Folder, Hash, Heart, Route } from "lucide-react";
import type { Folder as FolderEntity } from "@/domain/entities/folder";
import type { Note } from "@/domain/entities/note";
import { countWords, formatDate } from "@/lib/format";

type NoteInfoProps = {
  note: Note;
  folders: FolderEntity[];
  onMove: (folderId: string | null) => void;
};

export function NoteInfo({ note, folders, onMove }: NoteInfoProps) {
  return (
    <aside className="info-panel" aria-label="Información de la nota">
      <p className="eyebrow">Información</p>
      <h2 className="mt-1 truncate text-base font-semibold text-ink">
        {note.title}
      </h2>
      <dl className="info-list">
        <div>
          <dt>
            <Calendar size={15} /> Creada
          </dt>
          <dd>{formatDate(note.createdAt)}</dd>
        </div>
        <div>
          <dt>
            <Calendar size={15} /> Modificada
          </dt>
          <dd>{formatDate(note.updatedAt)}</dd>
        </div>
        <div>
          <dt>
            <Folder size={15} /> Carpeta
          </dt>
          <dd>
            <select
              value={note.folderId ?? ""}
              onChange={(event) => onMove(event.target.value || null)}
              aria-label="Mover nota a carpeta"
            >
              <option value="">Raíz</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </dd>
        </div>
        <div>
          <dt>
            <Route size={15} /> Ruta
          </dt>
          <dd className="break-all font-mono text-[0.68rem]">
            notes/{note.relativePath}
          </dd>
        </div>
        <div>
          <dt>
            <FileText size={15} /> Palabras
          </dt>
          <dd>{countWords(note.content)}</dd>
        </div>
        <div>
          <dt>
            <Hash size={15} /> Caracteres
          </dt>
          <dd>{note.content.length}</dd>
        </div>
        <div>
          <dt>
            <Heart size={15} /> Favorito
          </dt>
          <dd>{note.isFavorite ? "Sí" : "No"}</dd>
        </div>
      </dl>
    </aside>
  );
}
