import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder as FolderIcon,
  MoreHorizontal,
} from "lucide-react";
import type { Folder } from "@/domain/entities/folder";
import type { Note } from "@/domain/entities/note";

/** Tipo de dato con el que una nota viaja al arrastrarla a una carpeta. */
export const noteDragType = "application/x-diamnote-note";

type FolderTreeProps = {
  folders: Folder[];
  notes: Note[];
  selectedId: string | null;
  onSelect: (folderId: string) => void;
  onCreateNote: (folderId: string) => void;
  onManage: (folder: Folder) => void;
  onDropNote: (noteId: string, folderId: string) => void;
};

export function FolderTree({
  folders,
  notes,
  selectedId,
  onSelect,
  onCreateNote,
  onManage,
  onDropNote,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const children = useMemo(() => {
    const map = new Map<string | null, Folder[]>();
    for (const folder of [...folders].sort((a, b) =>
      a.name.localeCompare(b.name),
    ))
      map.set(folder.parentId, [...(map.get(folder.parentId) ?? []), folder]);
    return map;
  }, [folders]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const { folderId } of notes)
      if (folderId) map.set(folderId, (map.get(folderId) ?? 0) + 1);
    return map;
  }, [notes]);

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const renderBranch = (parentId: string | null, depth = 0): React.ReactNode =>
    (children.get(parentId) ?? []).map((folder) => {
      const hasChildren = children.has(folder.id);
      const isExpanded = expanded.has(folder.id);
      const count = counts.get(folder.id) ?? 0;
      return (
        <div key={folder.id}>
          <div
            className={`folder-row ${selectedId === folder.id ? "active" : ""} ${dropTarget === folder.id ? "is-drop-target" : ""}`}
            style={{ paddingLeft: `${depth * 14 + 4}px` }}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(noteDragType)) return;
              event.preventDefault();
              setDropTarget(folder.id);
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(event) => {
              setDropTarget(null);
              const noteId = event.dataTransfer.getData(noteDragType);
              if (!noteId) return;
              event.preventDefault();
              onDropNote(noteId, folder.id);
            }}
          >
            {hasChildren ? (
              <button
                className="folder-chevron"
                type="button"
                onClick={() => toggle(folder.id)}
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? "Contraer" : "Expandir"} ${folder.name}`}
              >
                {isExpanded ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
              </button>
            ) : (
              <span className="folder-chevron" />
            )}
            <button
              className="folder-main"
              type="button"
              aria-current={selectedId === folder.id}
              onClick={() => {
                onSelect(folder.id);
                if (hasChildren && !isExpanded) toggle(folder.id);
              }}
              title={folder.name}
            >
              <FolderIcon size={16} />
              <span className="truncate">{folder.name}</span>
              {count > 0 && <small>{count}</small>}
            </button>
            <span className="folder-actions">
              <button
                type="button"
                onClick={() => onCreateNote(folder.id)}
                aria-label={`Crear nota en ${folder.name}`}
                title="Nueva nota aquí"
              >
                <FilePlus2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => onManage(folder)}
                aria-label={`Opciones de ${folder.name}`}
                title="Renombrar, mover o eliminar"
              >
                <MoreHorizontal size={15} />
              </button>
            </span>
          </div>
          {hasChildren && isExpanded && renderBranch(folder.id, depth + 1)}
        </div>
      );
    });

  if (!folders.length)
    return (
      <p className="px-4 py-2 text-xs leading-relaxed text-muted">
        Crea una carpeta para empezar a organizar áreas de conocimiento.
      </p>
    );
  return <div className="folder-tree">{renderBranch(null)}</div>;
}
