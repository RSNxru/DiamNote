import { useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  CalendarDays,
  FilePlus2,
  FileText,
  GraduationCap,
  LayoutTemplate,
  Paperclip,
  Search,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { plain } from "@/application/knowledge";
import { noteTemplates } from "@/application/templates";
import type { SearchHit } from "@/domain/entities/note";
import { cleanExcerpt } from "@/lib/format";
import { noteRepository } from "@/lib/repositories";
import { useAiStore } from "@/stores/ai-store";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

type PaletteItem = {
  id: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
  run: () => void;
};

export function CommandPalette({ onSettings }: { onSettings: () => void }) {
  const notes = useNotesStore((state) => state.notes);
  const courses = useNotesStore((state) => state.courses);
  const attachments = useNotesStore((state) => state.attachments);
  const ui = useUiStore.getState();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ query: string; items: SearchHit[] }>({
    query: "",
    items: [],
  });
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const text = query.trim();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
  }, []);

  useEffect(() => {
    if (text.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void noteRepository
        .search(text)
        .then((items) => active && setHits({ query: text, items }))
        .catch(() => undefined);
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text]);

  const items = useMemo((): PaletteItem[] => {
    const words = plain(text).split(/\s+/).filter(Boolean);
    const matches = (value: string) => {
      const candidate = plain(value);
      return words.every((word) => candidate.includes(word));
    };
    const commands: PaletteItem[] = [
      {
        id: "new",
        label: "Nueva nota",
        detail: "Ctrl N",
        icon: FilePlus2,
        run: () => void ui.newNote(),
      },
      {
        id: "daily",
        label: "Nota de hoy",
        icon: CalendarDays,
        run: () => void ui.openDaily(),
      },
      {
        id: "ai",
        label: "Preguntar a la IA",
        detail: "Ctrl J",
        icon: Sparkles,
        run: () => ui.setAiOpen(true),
      },
      {
        id: "brain",
        label: "Mi cerebro",
        icon: Brain,
        run: () => void ui.setView("brain"),
      },
      {
        id: "courses",
        label: "Cursos",
        icon: GraduationCap,
        run: () => void ui.openCourse(null),
      },
      {
        id: "files",
        label: "Archivos",
        icon: Paperclip,
        run: () => void ui.setView("files"),
      },
      {
        id: "settings",
        label: "Configuración, copias e importación",
        icon: Settings,
        run: onSettings,
      },
      ...noteTemplates.map((template) => ({
        id: `template-${template.id}`,
        label: `Plantilla: ${template.label}`,
        icon: LayoutTemplate,
        run: () =>
          void ui.newNote({
            title: template.title,
            content: template.content,
            tags: template.tags,
          }),
      })),
    ];
    const noteItem = (id: string, label: string, detail?: string) => ({
      id: `note-${id}`,
      label,
      ...(detail ? { detail } : {}),
      icon: FileText,
      run: () => void ui.openNote(id),
    });
    if (!text)
      return [
        ...notes.slice(0, 6).map((note) => noteItem(note.id, note.title)),
        ...commands,
      ];

    const titled = notes.filter((note) => matches(note.title)).slice(0, 8);
    const shown = new Set(titled.map((note) => note.id));
    const found = hits.query === text ? hits.items : [];
    return [
      ...titled.map((note) => noteItem(note.id, note.title)),
      ...courses
        .filter((course) => matches(course.title))
        .map((course) => ({
          id: `course-${course.id}`,
          label: course.title,
          detail: "curso",
          icon: GraduationCap,
          run: () => void ui.openCourse(course.id),
        })),
      ...commands.filter((command) => matches(command.label)),
      ...found
        .filter((hit) => hit.kind === "note" && !shown.has(hit.id))
        .slice(0, 12)
        .map((hit) => noteItem(hit.id, hit.title, cleanExcerpt(hit.snippet))),
      ...found
        .filter((hit) => hit.kind === "attachment")
        .slice(0, 8)
        .flatMap((hit) => {
          const attachment = attachments.find((item) => item.id === hit.id);
          return attachment
            ? [
                {
                  id: `file-${hit.id}`,
                  label: hit.title,
                  detail: cleanExcerpt(hit.snippet),
                  icon: Paperclip,
                  run: () => ui.setViewer(attachment),
                },
              ]
            : [];
        }),
      {
        id: "create",
        label: `Crear nota “${text}”`,
        icon: FilePlus2,
        run: () => void ui.newNote({ title: text }),
      },
      {
        id: "ask",
        label: `Preguntar a la IA: ${text}`,
        icon: Sparkles,
        run: () => {
          ui.setAiOpen(true);
          const { hasKey, ask } = useAiStore.getState();
          if (hasKey) void ask(text, { kind: "vault" });
        },
      },
    ];
  }, [attachments, courses, hits, notes, onSettings, text, ui]);

  const active = Math.min(index, items.length - 1);
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const close = () => ui.setPaletteOpen(false);
  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    item.run();
  };

  return (
    <dialog
      ref={dialogRef}
      className="palette"
      aria-label="Buscar o ir a"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <div className="palette-body">
        <label>
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Buscar notas, archivos y acciones</span>
          <input
            autoFocus
            value={query}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={`palette-${items[active]?.id ?? ""}`}
            placeholder="Buscar notas, archivos, cursos o acciones…"
            onChange={(event) => {
              setQuery(event.target.value);
              setIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : items.length - 1;
                setIndex((active + step) % items.length);
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(items[active]);
              }
            }}
          />
        </label>
        <div id="palette-list" role="listbox" aria-label="Resultados">
          {items.map((item, position) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                id={`palette-${item.id}`}
                ref={position === active ? activeRef : null}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={position === active}
                className={position === active ? "active" : ""}
                onMouseMove={() => setIndex(position)}
                onClick={() => choose(item)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {item.detail && <small>{item.detail}</small>}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
