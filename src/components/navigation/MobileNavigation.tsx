import { Clock3, FolderTree, List, Settings, Star, Trash2 } from "lucide-react";
import type { NoteListFilter } from "@/domain/entities/note";

type MobileNavigationProps = {
  filter: NoteListFilter;
  onFilter: (filter: NoteListFilter) => void;
  onFolders: () => void;
  onSettings: () => void;
};

export function MobileNavigation({
  filter,
  onFilter,
  onFolders,
  onSettings,
}: MobileNavigationProps) {
  const items = [
    {
      label: "Notas",
      icon: List,
      action: () => onFilter("all"),
      active: filter === "all",
    },
    {
      label: "Recientes",
      icon: Clock3,
      action: () => onFilter("recent"),
      active: filter === "recent",
    },
    {
      label: "Favoritos",
      icon: Star,
      action: () => onFilter("favorites"),
      active: filter === "favorites",
    },
    { label: "Carpetas", icon: FolderTree, action: onFolders, active: false },
    {
      label: filter === "trash" ? "Papelera" : "Ajustes",
      icon: filter === "trash" ? Trash2 : Settings,
      action: filter === "trash" ? () => onFilter("trash") : onSettings,
      active: filter === "trash",
    },
  ];
  return (
    <nav className="mobile-nav" aria-label="Navegación principal">
      {items.map(({ label, icon: Icon, action, active }) => (
        <button
          key={label}
          className={active ? "active" : ""}
          type="button"
          onClick={action}
        >
          <Icon size={19} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
