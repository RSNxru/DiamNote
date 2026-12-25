import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  BellRing,
  Bold,
  CheckSquare,
  Code2,
  FileWarning,
  Highlighter,
  Paperclip,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  StickyNote,
  Table2,
  Trash2,
  Underline,
  Undo2,
  ListTree,
  UnfoldVertical,
} from "lucide-react";
import { LinkEditorPopover } from "@/components/editor/LinkEditorPopover";
import { ToolbarButton } from "@/components/editor/ToolbarButton";
import type { CalloutKind } from "@/components/editor/editor-extensions";
import {
  accentThemes,
  type AccentTheme,
} from "@/components/editor/editor-formatting";

type FormattingToolbarProps = {
  editor: Editor;
  disabled: boolean;
  isAddingFiles: boolean;
  onAddFiles: () => void;
  outlineOpen: boolean;
  onToggleOutline: () => void;
};

const inactiveToolbarState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  highlight: false,
  highlightColor: "#facc15",
  textColor: "#202333",
  code: false,
  link: false,
  linkHref: "",
  bulletList: false,
  orderedList: false,
  taskList: false,
  blockquote: false,
  codeBlock: false,
  paragraph: false,
  heading1: false,
  heading2: false,
  heading3: false,
  textAlign: "left",
  calloutNote: false,
  calloutTip: false,
  calloutRemember: false,
  calloutWarning: false,
  image: false,
  imageAlign: undefined as string | undefined,
  horizontalRule: false,
  dividerTheme: "neutral",
  table: false,
  tableTheme: "neutral",
  canUndo: false,
  canRedo: false,
};

const paragraphAlignmentOptions = [
  ["left", "Alinear a la izquierda", AlignLeft],
  ["center", "Centrar", AlignCenter],
  ["right", "Alinear a la derecha", AlignRight],
  ["justify", "Justificar", AlignJustify],
] as const;

const imageSizeOptions = [
  { width: 320, label: "pequeña", abbreviation: "S" },
  { width: 560, label: "mediana", abbreviation: "M" },
  { width: 840, label: "grande", abbreviation: "L" },
] as const;

const imageAlignmentOptions = [
  ["left", "Imagen a la izquierda", AlignLeft],
  ["center", "Centrar imagen", AlignCenter],
  ["right", "Imagen a la derecha", AlignRight],
] as const;

const accentThemeLabels: Record<AccentTheme, string> = {
  neutral: "Neutro",
  amber: "Ámbar",
  blue: "Azul",
  green: "Verde",
  red: "Rojo",
};

const setCallout = (editor: Editor, kind: CalloutKind) => {
  const chain = editor.chain().focus();
  if (editor.isActive("callout", { kind })) {
    chain.lift("callout").run();
  } else if (editor.isActive("callout")) {
    chain.updateAttributes("callout", { kind }).run();
  } else {
    chain.wrapIn("callout", { kind }).run();
  }
};

export function FormattingToolbar({
  editor,
  disabled,
  isAddingFiles,
  onAddFiles,
  outlineOpen,
  onToggleOutline,
}: FormattingToolbarProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [dividerTheme, setDividerTheme] = useState<AccentTheme>("neutral");
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (current.isDestroyed) return inactiveToolbarState;
      const paragraphAlignment = current.getAttributes("paragraph").textAlign;
      const headingAlignment = current.getAttributes("heading").textAlign;

      return {
        bold: current.isActive("bold"),
        italic: current.isActive("italic"),
        underline: current.isActive("underline"),
        strike: current.isActive("strike"),
        highlight: current.isActive("highlight"),
        highlightColor:
          (current.getAttributes("highlight").color as string | undefined) ??
          "#facc15",
        textColor:
          (current.getAttributes("textStyle").color as string | undefined) ??
          "#202333",
        code: current.isActive("code"),
        link: current.isActive("link"),
        linkHref:
          (current.getAttributes("link").href as string | undefined) ?? "",
        bulletList: current.isActive("bulletList"),
        orderedList: current.isActive("orderedList"),
        taskList: current.isActive("taskList"),
        blockquote: current.isActive("blockquote"),
        codeBlock: current.isActive("codeBlock"),
        paragraph: current.isActive("paragraph"),
        heading1: current.isActive("heading", { level: 1 }),
        heading2: current.isActive("heading", { level: 2 }),
        heading3: current.isActive("heading", { level: 3 }),
        textAlign: (headingAlignment ?? paragraphAlignment ?? "left") as string,
        calloutNote: current.isActive("callout", { kind: "note" }),
        calloutTip: current.isActive("callout", { kind: "tip" }),
        calloutRemember: current.isActive("callout", { kind: "remember" }),
        calloutWarning: current.isActive("callout", { kind: "warning" }),
        image: current.isActive("image"),
        imageAlign: current.getAttributes("image").align as string | undefined,
        horizontalRule: current.isActive("horizontalRule"),
        dividerTheme:
          (current.getAttributes("horizontalRule").color as
            string | undefined) ?? "neutral",
        table: current.isActive("table"),
        tableTheme:
          (current.getAttributes("table").theme as string | undefined) ??
          "neutral",
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });

  const textStyle = state?.heading1
    ? "heading1"
    : state?.heading2
      ? "heading2"
      : state?.heading3
        ? "heading3"
        : "paragraph";

  const applyLink = (href: string) => {
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
  };

  return (
    <div className="editor-ribbon" role="toolbar" aria-label="Formato visual">
      <div className="ribbon-scroll">
        <section
          className="ribbon-group"
          data-tone="history"
          aria-label="Historial"
        >
          <div className="ribbon-controls compact-controls">
            <ToolbarButton
              className="icon-only"
              label="Deshacer"
              disabled={disabled || !state?.canUndo}
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2 size={16} />
            </ToolbarButton>
            <ToolbarButton
              className="icon-only"
              label="Rehacer"
              disabled={disabled || !state?.canRedo}
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2 size={16} />
            </ToolbarButton>
          </div>
          <span className="ribbon-label">Historial</span>
        </section>

        <section
          className="ribbon-group"
          data-tone="text"
          aria-label="Estilo de texto"
        >
          <div className="ribbon-controls text-controls">
            <select
              className="ribbon-select"
              value={textStyle}
              disabled={disabled}
              onChange={(event) => {
                const chain = editor.chain().focus();
                const style = event.target.value;
                if (style === "heading1") chain.setHeading({ level: 1 }).run();
                else if (style === "heading2")
                  chain.setHeading({ level: 2 }).run();
                else if (style === "heading3")
                  chain.setHeading({ level: 3 }).run();
                else chain.setParagraph().run();
              }}
              aria-label="Estilo del bloque actual"
              title="Afecta solo el bloque actual o los bloques seleccionados"
            >
              <option value="paragraph">Texto normal</option>
              <option value="heading1">Título principal</option>
              <option value="heading2">Subtítulo</option>
              <option value="heading3">Encabezado menor</option>
            </select>
            <ToolbarButton
              label="Negrita"
              active={state?.bold}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Negrita (Ctrl+B)"
            >
              <Bold size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Cursiva"
              active={state?.italic}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Cursiva (Ctrl+I)"
            >
              <Italic size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Subrayado"
              active={state?.underline}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              title="Subrayado (Ctrl+U)"
            >
              <Underline size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Tachado"
              active={state?.strike}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <Strikethrough size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Destacar texto"
              active={state?.highlight}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleHighlight().run()}
            >
              <Highlighter size={16} />
            </ToolbarButton>
            <label className="ribbon-color-control" title="Color de destacado">
              <Highlighter size={14} aria-hidden="true" />
              <input
                type="color"
                value={state?.highlightColor ?? "#facc15"}
                disabled={disabled}
                onChange={(event) =>
                  editor
                    .chain()
                    .focus()
                    .setHighlight({ color: event.target.value })
                    .run()
                }
                aria-label="Color de destacado"
              />
            </label>
            <label className="ribbon-color-control" title="Color del texto">
              <Palette size={14} aria-hidden="true" />
              <input
                type="color"
                value={state?.textColor ?? "#202333"}
                disabled={disabled}
                onChange={(event) =>
                  editor.chain().focus().setColor(event.target.value).run()
                }
                aria-label="Color del texto"
              />
            </label>
            <ToolbarButton
              label="Código en línea"
              active={state?.code}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              <Code2 size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Agregar o editar enlace"
              active={state?.link}
              disabled={disabled}
              onClick={() => setLinkOpen((open) => !open)}
            >
              <Link2 size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Limpiar formato"
              disabled={disabled}
              onClick={() =>
                editor.chain().focus().unsetAllMarks().clearNodes().run()
              }
            >
              <RemoveFormatting size={16} />
            </ToolbarButton>
          </div>
          <span className="ribbon-label">Texto</span>
        </section>

        <section
          className="ribbon-group"
          data-tone="paragraph"
          aria-label="Párrafo"
        >
          <div className="ribbon-controls paragraph-controls">
            <ToolbarButton
              label="Lista con viñetas"
              active={state?.bulletList}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              <List size={17} />
            </ToolbarButton>
            <ToolbarButton
              label="Lista numerada"
              active={state?.orderedList}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered size={17} />
            </ToolbarButton>
            <ToolbarButton
              label="Lista de tareas"
              active={state?.taskList}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              title="Cada párrafo seleccionado se convierte en una tarea"
            >
              <CheckSquare size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Cita"
              active={state?.blockquote}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              <Quote size={16} />
            </ToolbarButton>
            <ToolbarButton
              label="Bloque de código"
              active={state?.codeBlock}
              disabled={disabled}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              <Code2 size={16} />
            </ToolbarButton>
            {paragraphAlignmentOptions.map(([alignment, label, Icon]) => (
              <ToolbarButton
                key={alignment}
                label={label}
                active={state?.textAlign === alignment}
                disabled={disabled || state?.codeBlock}
                onClick={() =>
                  editor.chain().focus().setTextAlign(alignment).run()
                }
                title={`${label}: solo el párrafo actual o la selección`}
              >
                <Icon size={17} />
              </ToolbarButton>
            ))}
          </div>
          <span className="ribbon-label">Párrafo</span>
        </section>

        <section
          className="ribbon-group"
          data-tone="highlight"
          aria-label="Bloques destacados"
        >
          <div className="ribbon-controls callout-controls">
            <ToolbarButton
              className="labeled"
              label="Apunte"
              active={state?.calloutNote}
              disabled={disabled}
              onClick={() => setCallout(editor, "note")}
            >
              <StickyNote size={15} /> Apunte
            </ToolbarButton>
            <ToolbarButton
              className="labeled"
              label="Consejo"
              active={state?.calloutTip}
              disabled={disabled}
              onClick={() => setCallout(editor, "tip")}
            >
              <Lightbulb size={15} /> Consejo
            </ToolbarButton>
            <ToolbarButton
              className="labeled"
              label="Recordar"
              active={state?.calloutRemember}
              disabled={disabled}
              onClick={() => setCallout(editor, "remember")}
            >
              <BellRing size={15} /> Recordar
            </ToolbarButton>
            <ToolbarButton
              className="labeled"
              label="Advertencia"
              active={state?.calloutWarning}
              disabled={disabled}
              onClick={() => setCallout(editor, "warning")}
            >
              <FileWarning size={15} /> Advertencia
            </ToolbarButton>
          </div>
          <span className="ribbon-label">Destacar</span>
        </section>

        <section
          className="ribbon-group"
          data-tone="insert"
          aria-label="Insertar"
        >
          <div className="ribbon-controls image-controls">
            <ToolbarButton
              className="labeled primary-tool"
              label="Insertar imagen o archivo"
              disabled={disabled || isAddingFiles}
              onClick={onAddFiles}
            >
              <Paperclip size={16} />
              {isAddingFiles ? "Agregando…" : "Archivo"}
            </ToolbarButton>
            <ToolbarButton
              className="labeled"
              label="Insertar tabla"
              disabled={disabled}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                  .run()
              }
            >
              <Table2 size={16} /> Tabla 3×3
            </ToolbarButton>
            <ToolbarButton
              label="Insertar separador"
              disabled={disabled}
              onClick={() =>
                editor
                  .chain()
                  .focus()
                  .insertContent({
                    type: "horizontalRule",
                    attrs: { color: dividerTheme },
                  })
                  .run()
              }
            >
              <Minus size={17} />
            </ToolbarButton>
            <select
              className="ribbon-select compact-select"
              value={state?.horizontalRule ? state.dividerTheme : dividerTheme}
              disabled={disabled}
              onChange={(event) => {
                const theme = event.target.value as AccentTheme;
                setDividerTheme(theme);
                if (state?.horizontalRule) {
                  editor
                    .chain()
                    .focus()
                    .updateAttributes("horizontalRule", { color: theme })
                    .run();
                }
              }}
              aria-label="Color del separador"
              title={
                state?.horizontalRule
                  ? "Cambiar el separador seleccionado"
                  : "Color para el próximo separador"
              }
            >
              {accentThemes.map((theme) => (
                <option value={theme} key={theme}>
                  Línea {accentThemeLabels[theme]}
                </option>
              ))}
            </select>
          </div>
          <span className="ribbon-label">Insertar</span>
        </section>

        <section
          className="ribbon-group"
          data-tone="tools"
          aria-label="Herramientas"
        >
          <div className="ribbon-controls tools-controls">
            <ToolbarButton
              className="labeled"
              label={outlineOpen ? "Ocultar índice" : "Mostrar índice"}
              active={outlineOpen}
              disabled={disabled}
              onClick={onToggleOutline}
            >
              <ListTree size={16} /> Índice
            </ToolbarButton>
            <ToolbarButton
              className="labeled"
              label="Expandir todas las secciones"
              disabled={disabled}
              onClick={() => editor.commands.expandAllHeadingSections()}
            >
              <UnfoldVertical size={16} /> Expandir
            </ToolbarButton>
          </div>
          <span className="ribbon-label">Herramientas</span>
        </section>

        {state?.table && !disabled && (
          <section
            className="ribbon-group contextual-group"
            data-tone="context"
            aria-label="Editar tabla"
          >
            <div className="ribbon-controls table-controls">
              <select
                className="ribbon-select table-theme-select"
                value={state.tableTheme}
                onChange={(event) =>
                  editor
                    .chain()
                    .focus()
                    .updateAttributes("table", {
                      theme: event.target.value as AccentTheme,
                    })
                    .run()
                }
                aria-label="Color de la tabla"
              >
                {accentThemes.map((theme) => (
                  <option value={theme} key={theme}>
                    Tabla {accentThemeLabels[theme]}
                  </option>
                ))}
              </select>
              <ToolbarButton
                className="labeled"
                label="Agregar fila antes"
                onClick={() => editor.chain().focus().addRowBefore().run()}
              >
                Fila ↑ +
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Agregar fila después"
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                Fila ↓ +
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Eliminar fila"
                onClick={() => editor.chain().focus().deleteRow().run()}
              >
                Fila −
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Agregar columna antes"
                onClick={() => editor.chain().focus().addColumnBefore().run()}
              >
                Col. ← +
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Agregar columna después"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
              >
                Col. → +
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Eliminar columna"
                onClick={() => editor.chain().focus().deleteColumn().run()}
              >
                Col. −
              </ToolbarButton>
              <ToolbarButton
                className="labeled"
                label="Alternar fila de encabezado"
                onClick={() => editor.chain().focus().toggleHeaderRow().run()}
              >
                Encabezado
              </ToolbarButton>
              <ToolbarButton
                className="danger-tool"
                label="Eliminar tabla"
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                <Trash2 size={15} />
              </ToolbarButton>
            </div>
            <span className="ribbon-label">Tabla</span>
          </section>
        )}

        {state?.image && !disabled && (
          <section
            className="ribbon-group contextual-group"
            data-tone="context"
            aria-label="Editar imagen"
          >
            <div className="ribbon-controls image-controls">
              {imageSizeOptions.map(({ width, label, abbreviation }) => (
                <ToolbarButton
                  key={width}
                  className="size-button"
                  label={`Imagen ${label}`}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .updateAttributes("image", { width, height: null })
                      .run()
                  }
                >
                  {abbreviation}
                </ToolbarButton>
              ))}
              {imageAlignmentOptions.map(([alignment, label, Icon]) => (
                <ToolbarButton
                  key={alignment}
                  label={label}
                  active={state.imageAlign === alignment}
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .updateAttributes("image", { align: alignment })
                      .run()
                  }
                >
                  <Icon size={15} />
                </ToolbarButton>
              ))}
              <ToolbarButton
                className="danger-tool"
                label="Quitar imagen de la nota"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                <Trash2 size={15} />
              </ToolbarButton>
            </div>
            <span className="ribbon-label">Imagen</span>
          </section>
        )}
      </div>

      {linkOpen && (
        <LinkEditorPopover
          initialValue={state?.linkHref ?? ""}
          hasLink={state?.link ?? false}
          onApply={applyLink}
          onRemove={() => {
            editor.chain().focus().extendMarkRange("link").unsetLink().run();
            setLinkOpen(false);
          }}
          onClose={() => setLinkOpen(false)}
        />
      )}
    </div>
  );
}
