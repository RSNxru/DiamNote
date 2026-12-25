import { useMemo } from "react";
import {
  Brain,
  CalendarDays,
  Clock3,
  FilePlus2,
  FolderPlus,
  GraduationCap,
  List,
  Paperclip,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { countTags, titleKey } from "@/application/knowledge";
import { DiamondLogo } from "@/components/common/DiamondLogo";
import type { FolderDialog } from "@/components/navigation/FolderModal";
import { FolderTree } from "@/components/navigation/FolderTree";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore, type AppView } from "@/stores/ui-store";

type SidebarProps = {
  onFolder: (dialog: FolderDialog) => void;
  onSettings: () => void;
};

const collections = [
  { kind: "all", label: "Todas las notas", icon: List },
  { kind: "recent", label: "Recientes", icon: Clock3 },
  { kind: "favorites", label: "Favoritos", icon: Star },
] as const;

const views: { id: AppView; label: string; icon: typeof List }[] = [
  { id: "brain", label: "Mi cerebro", icon: Brain },
  { id: "courses", label: "Cursos", icon: GraduationCap },
  { id: "files", label: "Archivos", icon: Paperclip },
];

/** Carpetas y etiquetas; el menú móvil muestra la misma lista en una ventana. */
export function KnowledgeAreas({ onFolder }: Pick<SidebarProps, "onFolder">) {
  const folders = useNotesStore((state) => state.folders);
  const notes = useNotesStore((state) => state.notes);
  const moveNote = useNotesStore((state) => state.moveNote);
  const view = useUiStore((state) => state.view);
  const filter = useUiStore((state) => state.filter);
  const setFilter = useUiStore((state) => state.setFilter);
  const newNote = useUiStore((state) => state.newNote);
  const tags = useMemo(() => countTags(notes), [notes]);
  const isNotes = view === "notes";

  return (
    <>
      <div className="section-label">
        <span>Áreas de conocimiento</span>
        <button
          type="button"
          onClick={() => onFolder({ mode: "create", parentId: null })}
          aria-label="Crear carpeta"
          title="Nueva carpeta"
        >
          <FolderPlus size={15} />
        </button>
      </div>
      <FolderTree
        folders={folders}
        notes={notes}
        selectedId={
          isNotes && filter.kind === "folder" ? filter.folderId : null
        }
        onSelect={(folderId) => void setFilter({ kind: "folder", folderId })}
        onCreateNote={(folderId) => void newNote({ folderId })}
        onManage={(folder) => onFolder({ mode: "manage", folder })}
        onDropNote={(noteId, folderId) => void moveNote(noteId, folderId)}
      />
      {tags.length > 0 && (
        <>
          <div className="section-label">
            <span>Etiquetas</span>
          </div>
          <div className="tag-cloud">
            {tags.map(({ tag, count }) => {
              const active =
                isNotes &&
                filter.kind === "tag" &&
                titleKey(filter.tag) === titleKey(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`tag-chip ${active ? "active" : ""}`}
                  aria-pressed={active}
                  onClick={() => void setFilter({ kind: "tag", tag })}
                >
                  #{tag} <small>{count}</small>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

export function Sidebar({ onFolder, onSettings }: SidebarProps) {
  const view = useUiStore((state) => state.view);
  const filter = useUiStore((state) => state.filter);
  const aiOpen = useUiStore((state) => state.aiOpen);
  const { setView, setFilter, setPaletteOpen, setAiOpen, newNote, openDaily } =
    useUiStore.getState();
  const newNoteHere = () =>
    void newNote(
      filter.kind === "folder" ? { folderId: filter.folderId } : undefined,
    );

  return (
    <aside className="sidebar desktop-sidebar">
      <header className="px-4 pb-4 pt-5">
        <DiamondLogo />
      </header>
      <div className="sidebar-actions">
        <button className="primary-button" type="button" onClick={newNoteHere}>
          <FilePlus2 size={17} /> Nueva nota
        </button>
        <button
          className="secondary-button icon-only"
          type="button"
          onClick={() => void openDaily()}
          aria-label="Nota de hoy"
          title="Nota de hoy"
        >
          <CalendarDays size={17} />
        </button>
        <button
          className="search-launcher"
          type="button"
          onClick={() => setPaletteOpen(true)}
        >
          <Search size={15} /> Buscar o ir a… <kbd>Ctrl K</kbd>
        </button>
      </div>
      <nav className="sidebar-nav" aria-label="Vistas de notas">
        {collections.map(({ kind, label, icon: Icon }) => {
          const active = view === "notes" && filter.kind === kind;
          return (
            <button
              key={kind}
              className={active ? "active" : ""}
              aria-current={active}
              type="button"
              onClick={() => void setFilter({ kind })}
            >
              <Icon size={17} /> {label}
            </button>
          );
        })}
      </nav>
      <nav className="sidebar-nav sidebar-spaces" aria-label="Espacios">
        {views.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={view === id ? "active" : ""}
            aria-current={view === id}
            type="button"
            onClick={() => void setView(id)}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
        <button
          type="button"
          className={aiOpen ? "active" : ""}
          aria-pressed={aiOpen}
          onClick={() => setAiOpen(!aiOpen)}
        >
          <Sparkles size={17} /> Preguntar a la IA
        </button>
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <KnowledgeAreas onFolder={onFolder} />
      </div>
      <nav className="sidebar-nav border-t border-line py-3" aria-label="Más">
        <button
          className={
            view === "notes" && filter.kind === "trash" ? "active" : ""
          }
          type="button"
          onClick={() => void setFilter({ kind: "trash" })}
        >
          <Trash2 size={17} /> Papelera
        </button>
        <button type="button" onClick={onSettings}>
          <Settings size={17} /> Configuración
        </button>
      </nav>
    </aside>
  );
}
