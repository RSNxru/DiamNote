import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ChevronDown, ChevronRight, ListTree, X } from "lucide-react";
import { isHeadingSectionCollapsed } from "@/components/editor/collapsible-headings";

type DocumentOutlineProps = {
  editor: Editor;
  onClose: () => void;
};

const emptyOutline = {
  headings: [] as Array<{
    id: string;
    level: number;
    position: number;
    text: string;
    collapsed: boolean;
  }>,
  words: 0,
  characters: 0,
};

export function DocumentOutline({ editor, onClose }: DocumentOutlineProps) {
  const outline = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (current.isDestroyed) return emptyOutline;
      const headings: (typeof emptyOutline)["headings"] = [];
      current.state.doc.descendants((node, position) => {
        if (node.type.name !== "heading") return;
        const text = node.textContent.trim() || "Encabezado sin texto";
        headings.push({
          id: `${position}-${node.attrs.level}-${text}`,
          level: Number(node.attrs.level),
          position,
          text,
          collapsed: isHeadingSectionCollapsed(current.state, position),
        });
      });
      const text = current.state.doc.textContent;
      return {
        headings,
        words: text.trim() ? text.trim().split(/\s+/u).length : 0,
        characters: text.length,
      };
    },
  });

  const navigateTo = (position: number) => {
    editor
      .chain()
      .focus()
      .setTextSelection(position + 1)
      .scrollIntoView()
      .run();
  };

  return (
    <aside className="document-outline" aria-label="Índice de la nota">
      <header className="outline-header">
        <span>
          <ListTree size={16} /> Índice
        </span>
        <button type="button" onClick={onClose} aria-label="Cerrar índice">
          <X size={15} />
        </button>
      </header>

      <nav className="outline-navigation" aria-label="Secciones de la nota">
        {outline?.headings.length ? (
          outline.headings.map((heading) => (
            <div
              className="outline-item"
              data-level={heading.level}
              key={heading.id}
            >
              <button
                type="button"
                className="outline-fold"
                onClick={() =>
                  editor.commands.toggleHeadingSection(heading.position)
                }
                aria-label={`${heading.collapsed ? "Expandir" : "Contraer"} ${heading.text}`}
                aria-expanded={!heading.collapsed}
              >
                {heading.collapsed ? (
                  <ChevronRight size={14} />
                ) : (
                  <ChevronDown size={14} />
                )}
              </button>
              <button
                type="button"
                className="outline-link"
                onClick={() => navigateTo(heading.position)}
                title={heading.text}
              >
                {heading.text}
              </button>
            </div>
          ))
        ) : (
          <p className="outline-empty">
            Usa títulos o subtítulos para crear un índice navegable.
          </p>
        )}
      </nav>

      <footer className="outline-stats" aria-label="Estadísticas de la nota">
        <span>{outline?.words ?? 0} palabras</span>
        <span>{outline?.characters ?? 0} caracteres</span>
      </footer>
    </aside>
  );
}
