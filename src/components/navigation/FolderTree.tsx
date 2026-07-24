import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
} from "lucide-react";
import type { Folder } from "@/domain/entities/folder";

type FolderTreeProps = {
  folders: Folder[];
  onCreateNote: (folderId: string) => void;
  onCreateChild: (folderId: string) => void;
  onRename: (folder: Folder) => void;
};

export function FolderTree({
  folders,
  onCreateNote,
  onCreateChild,
  onRename,
}: FolderTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const children = useMemo(() => {
    const map = new Map<string | null, Folder[]>();
    for (const folder of folders) {
      const siblings = map.get(folder.parentId) ?? [];
      siblings.push(folder);
      map.set(folder.parentId, siblings);
    }
    for (const siblings of map.values())
      siblings.sort((a, b) => a.name.localeCompare(b.name));
    return map;
  }, [folders]);

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderBranch = (parentId: string | null, depth = 0): React.ReactNode =>
    (children.get(parentId) ?? []).map((folder) => {
      const hasChildren = (children.get(folder.id)?.length ?? 0) > 0;
      const isExpanded = expanded.has(folder.id);
      return (
        <div key={folder.id}>
          <div
            className="folder-row group"
            style={{ paddingLeft: `${depth * 14 + 4}px` }}
          >
            <button
              className="folder-main"
              type="button"
              onClick={() => toggle(folder.id)}
              aria-expanded={hasChildren ? isExpanded : undefined}
              title={
                hasChildren
                  ? `${isExpanded ? "Contraer" : "Expandir"} ${folder.name}`
                  : folder.name
              }
            >
              <span className="folder-chevron" aria-hidden="true">
                {hasChildren ? (
                  isExpanded ? (
                    <ChevronDown size={14} />
                  ) : (
                    <ChevronRight size={14} />
                  )
                ) : (
                  <span className="w-3.5" />
                )}
              </span>
              <FolderIcon size={16} />
              <span className="truncate">{folder.name}</span>
            </button>
            <span className="folder-actions">
              <button
                type="button"
                onClick={() => onCreateNote(folder.id)}
                aria-label={`Crear nota en ${folder.name}`}
              >
                <FilePlus2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => onCreateChild(folder.id)}
                aria-label={`Crear subcarpeta en ${folder.name}`}
              >
                <FolderPlus size={14} />
              </button>
              <button
                type="button"
                onClick={() => onRename(folder)}
                aria-label={`Renombrar ${folder.name}`}
              >
                <Pencil size={13} />
              </button>
            </span>
          </div>
          {hasChildren && isExpanded && renderBranch(folder.id, depth + 1)}
        </div>
      );
    });

  if (!folders.length)
    return (
      <p className="px-3 py-2 text-xs leading-relaxed text-muted">
        Crea una carpeta para empezar a organizar áreas de conocimiento.
      </p>
    );
  return <div className="folder-tree">{renderBranch(null)}</div>;
}
