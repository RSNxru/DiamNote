import { Extension, type Editor, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import {
  CalendarDays,
  Code2,
  FilePlus2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Lightbulb,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Paperclip,
  Pin,
  Quote,
  StickyNote,
  Table2,
  TriangleAlert,
} from "lucide-react";
import { plain, titleKey } from "@/application/knowledge";
import { dailyTitle } from "@/application/templates";
import {
  SuggestionMenu,
  type SuggestionItem,
  type SuggestionMenuHandle,
} from "@/components/editor/SuggestionMenu";
import { useNotesStore } from "@/stores/notes-store";

/** Pide al contenedor del editor que abra el selector de archivos. */
export const pickFilesEvent = "diamnote:pick-files";

const popup =
  (label: string): NonNullable<SuggestionOptions<SuggestionItem>["render"]> =>
  () => {
    let renderer: ReactRenderer<SuggestionMenuHandle> | null = null;
    let unmount: (() => void) | null = null;
    return {
      onStart: (props) => {
        renderer = new ReactRenderer(SuggestionMenu, {
          editor: props.editor,
          props: { items: props.items, command: props.command, label },
        });
        renderer.element.classList.add("suggestion-popup");
        unmount = props.mount(renderer.element);
      },
      onUpdate: (props) =>
        renderer?.updateProps({ items: props.items, command: props.command }),
      onKeyDown: ({ event }) => renderer?.ref?.onKeyDown(event) ?? false,
      onExit: () => {
        unmount?.();
        renderer?.destroy();
        renderer = null;
      },
    };
  };

export const noteSuggestions = (query: string): SuggestionItem[] => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const { notes } = useNotesStore.getState();
  const matches = notes
    .filter((note) => {
      const title = plain(note.title);
      return words.every((word) => title.includes(word));
    })
    .slice(0, 8)
    .map((note) => ({ id: note.id, label: note.title, icon: FileText }));
  const title = query.trim().replaceAll("|", "-");
  const exists = notes.some((note) => titleKey(note.title) === titleKey(title));
  return title && !exists && !/[[\]]/.test(title)
    ? [
        ...matches,
        { id: "new", label: title, detail: "nota nueva", icon: FilePlus2 },
      ]
    : matches;
};

type SlashItem = SuggestionItem & {
  keywords: string;
  run: (editor: Editor, range: Range) => void;
};

const callout = (kind: string) => (editor: Editor, range: Range) =>
  editor
    .chain()
    .focus()
    .deleteRange(range)
    .insertContent({
      type: "callout",
      attrs: { kind },
      content: [{ type: "paragraph" }],
    })
    // Deja el cursor dentro del recuadro recién insertado.
    .setTextSelection(range.from + 1)
    .run();

const slashItems: SlashItem[] = [
  ...[Heading1, Heading2, Heading3].map((icon, index) => ({
    id: `heading-${index + 1}`,
    label: ["Título", "Subtítulo", "Sección"][index] ?? "Título",
    keywords: `h${index + 1} encabezado`,
    icon,
    run: (editor: Editor, range: Range) =>
      void editor
        .chain()
        .focus()
        .deleteRange(range)
        .setHeading({ level: (index + 1) as 1 | 2 | 3 })
        .run(),
  })),
  {
    id: "tasks",
    label: "Lista de tareas",
    keywords: "todo pendientes checkbox",
    icon: ListChecks,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    id: "bullets",
    label: "Lista con viñetas",
    keywords: "puntos",
    icon: List,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    id: "numbers",
    label: "Lista numerada",
    keywords: "orden pasos",
    icon: ListOrdered,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    id: "note-link",
    label: "Enlazar otra nota",
    detail: "[[",
    keywords: "neurona conexion relacion",
    icon: Link2,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).insertContent("[[").run(),
  },
  {
    id: "file",
    label: "Imagen o archivo",
    keywords: "adjuntar subir pdf foto audio video",
    icon: Paperclip,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      editor.view.dom.dispatchEvent(
        new Event(pickFilesEvent, { bubbles: true }),
      );
    },
  },
  {
    id: "table",
    label: "Tabla",
    keywords: "columnas filas",
    icon: Table2,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    id: "quote",
    label: "Cita",
    keywords: "frase",
    icon: Quote,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    id: "code",
    label: "Bloque de código",
    keywords: "programacion comando",
    icon: Code2,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
  },
  {
    id: "divider",
    label: "Separador",
    keywords: "linea",
    icon: Minus,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    id: "callout-note",
    label: "Recuadro: apunte",
    keywords: "destacado",
    icon: StickyNote,
    run: callout("note"),
  },
  {
    id: "callout-tip",
    label: "Recuadro: consejo",
    keywords: "destacado",
    icon: Lightbulb,
    run: callout("tip"),
  },
  {
    id: "callout-remember",
    label: "Recuadro: recordar",
    keywords: "destacado importante",
    icon: Pin,
    run: callout("remember"),
  },
  {
    id: "callout-warning",
    label: "Recuadro: advertencia",
    keywords: "destacado cuidado",
    icon: TriangleAlert,
    run: callout("warning"),
  },
  {
    id: "today",
    label: "Fecha de hoy",
    keywords: "dia diario",
    icon: CalendarDays,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: "wikiLink", attrs: { target: dailyTitle() } })
        .run(),
  },
];

export const slashSuggestions = (query: string): SlashItem[] =>
  slashItems.filter((item) =>
    plain(`${item.label} ${item.keywords}`).includes(plain(query)),
  );

export const EditorSuggestions = Extension.create({
  name: "editorSuggestions",
  addProseMirrorPlugins() {
    const outsideCode: SuggestionOptions["allow"] = ({ state, range }) =>
      !state.doc.resolve(range.from).parent.type.spec.code;
    return [
      Suggestion<SuggestionItem>({
        editor: this.editor,
        pluginKey: new PluginKey("noteSuggestion"),
        char: "[[",
        allowSpaces: true,
        allowedPrefixes: null,
        allow: outsideCode,
        items: ({ query }) => noteSuggestions(query),
        render: popup("Notas para enlazar"),
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .insertContentAt(range, {
              type: "wikiLink",
              attrs: { target: props.label },
            })
            .run();
        },
      }),
      Suggestion<SuggestionItem>({
        editor: this.editor,
        pluginKey: new PluginKey("slashSuggestion"),
        char: "/",
        allow: outsideCode,
        items: ({ query }) => slashSuggestions(query),
        render: popup("Insertar"),
        command: ({ editor, range, props }) =>
          slashItems.find((item) => item.id === props.id)?.run(editor, range),
      }),
    ];
  },
});
