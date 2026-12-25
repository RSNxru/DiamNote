import { Brain, FolderTree, GraduationCap, List, Settings } from "lucide-react";
import { useUiStore } from "@/stores/ui-store";

type MobileNavigationProps = { onFolders: () => void; onSettings: () => void };

export function MobileNavigation({
  onFolders,
  onSettings,
}: MobileNavigationProps) {
  const view = useUiStore((state) => state.view);
  const { setFilter, setView } = useUiStore.getState();
  const items = [
    {
      label: "Notas",
      icon: List,
      action: () => void setFilter({ kind: "all" }),
      active: view === "notes",
    },
    {
      label: "Cursos",
      icon: GraduationCap,
      action: () => void setView("courses"),
      active: view === "courses",
    },
    {
      label: "Cerebro",
      icon: Brain,
      action: () => void setView("brain"),
      active: view === "brain",
    },
    { label: "Carpetas", icon: FolderTree, action: onFolders, active: false },
    { label: "Ajustes", icon: Settings, action: onSettings, active: false },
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
