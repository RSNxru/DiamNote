import {
  Brain,
  Clock3,
  FilePlus2,
  FolderPlus,
  List,
  Settings,
  Star,
  Trash2,
} from "lucide-react";
import type { Folder } from "@/domain/entities/folder";
import type { NoteListFilter } from "@/domain/entities/note";
import { DiamondLogo } from "@/components/common/DiamondLogo";
import { FolderTree } from "@/components/navigation/FolderTree";

type SidebarProps = {
  filter: NoteListFilter;
  folders: Folder[];
  onFilter: (filter: NoteListFilter) => void;
  onCreateNote: (folderId?: string | null) => void;
  onCreateFolder: (parentId?: string | null) => void;
  onRenameFolder: (folder: Folder) => void;
  onSettings: () => void;
};

const views: { id: NoteListFilter; label: string; icon: typeof List }[] = [
  { id: "all", label: "Todas las notas", icon: List },
  { id: "recent", label: "Recientes", icon: Clock3 },
  { id: "favorites", label: "Favoritos", icon: Star },
  { id: "trash", label: "Papelera", icon: Trash2 },
];

export function Sidebar({
  filter,
  folders,
  onFilter,
  onCreateNote,
  onCreateFolder,
  onRenameFolder,
  onSettings,
}: SidebarProps) {
  return (
    <aside className="sidebar desktop-sidebar">
      <header className="px-4 pb-5 pt-5">
        <DiamondLogo />
      </header>
      <div className="grid grid-cols-2 gap-2 px-3 pb-4">
        <button
          className="primary-button col-span-2"
          type="button"
          onClick={() => onCreateNote(null)}
        >
          <FilePlus2 size={17} /> Nueva nota
        </button>
        <button
          className="secondary-button col-span-2"
          type="button"
          onClick={() => onCreateFolder(null)}
        >
          <FolderPlus size={16} /> Nueva carpeta
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="Vistas de notas">
        {views.slice(0, 3).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={filter === id ? "active" : ""}
            type="button"
            onClick={() => onFilter(id)}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </nav>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
        <div className="section-label">
          <span>Áreas de conocimiento</span>
          <button
            type="button"
            onClick={() => onCreateFolder(null)}
            aria-label="Crear carpeta"
          >
            <FolderPlus size={15} />
          </button>
        </div>
        <FolderTree
          folders={folders}
          onCreateNote={(id) => onCreateNote(id)}
          onCreateChild={(id) => onCreateFolder(id)}
          onRename={onRenameFolder}
        />
      </div>
      <nav className="sidebar-nav border-t border-line py-3">
        <button
          className={filter === "trash" ? "active" : ""}
          type="button"
          onClick={() => onFilter("trash")}
        >
          <Trash2 size={17} /> Papelera
        </button>
        <button type="button" disabled title="Disponible en Fase 1B">
          <Brain size={17} /> Mi cerebro <small>Próximamente</small>
        </button>
        <button type="button" onClick={onSettings}>
          <Settings size={17} /> Configuración
        </button>
      </nav>
    </aside>
  );
}
