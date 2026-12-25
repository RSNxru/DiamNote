import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { DocumentOutline } from "@/components/editor/DocumentOutline";
import {
  editorMarkdown,
  visualEditorExtensions,
} from "@/components/editor/editor-extensions";
import { pickFilesEvent } from "@/components/editor/editor-suggestions";
import { FormattingToolbar } from "@/components/editor/FormattingToolbar";
import { attachmentKind, type Attachment } from "@/domain/entities/attachment";
import { vaultRepository } from "@/lib/repositories";
import { useUiStore } from "@/stores/ui-store";

export type RichTextEditorHandle = {
  addFiles: (files: File[]) => Promise<void>;
};

type RichTextEditorProps = {
  content: string;
  disabled: boolean;
  onChange: (markdown: string) => void;
  /** Guarda los archivos y devuelve los que quedaron en la bóveda. */
  onFiles: (files: File[]) => Promise<Attachment[]>;
};

const editorAttributes = {
  class: "rich-document",
  "aria-label": "Contenido de la nota",
};

const attachmentContent = (attachment: Attachment): JSONContent[] =>
  attachmentKind(attachment) === "image"
    ? [
        {
          type: "image",
          attrs: {
            src: attachment.path,
            alt: attachment.fileName
              .replace(/\.[^.]+$/, "")
              .replace(/[-_]+/g, " "),
            align: "center",
          },
        },
      ]
    : [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: attachment.fileName,
              marks: [{ type: "link", attrs: { href: attachment.path } }],
            },
          ],
        },
      ];

/** Las notas y archivos se abren con un clic; una web necesita Ctrl+clic para poder editarla. */
const followLink = (event: MouseEvent): boolean => {
  const element = event.target instanceof Element ? event.target : null;
  const wiki = element?.closest<HTMLElement>("[data-wiki-target]");
  if (wiki) {
    event.preventDefault();
    void useUiStore.getState().openTarget(wiki.dataset.wikiTarget ?? "");
    return true;
  }
  const href = element?.closest("a[href]")?.getAttribute("href");
  if (!href) return false;
  event.preventDefault();
  if (href.startsWith("/assets/")) {
    useUiStore.getState().openAttachment(href);
    return true;
  }
  if (!(event.ctrlKey || event.metaKey)) return false;
  void vaultRepository.openExternal(href).catch(() => undefined);
  return true;
};

const filesFrom = (data: DataTransfer | null): File[] => [
  ...(data?.files ?? []),
];

export const RichTextEditor = forwardRef<
  RichTextEditorHandle,
  RichTextEditorProps
>(function RichTextEditor({ content, disabled, onChange, onFiles }, ref) {
  const [outlineOpen, setOutlineOpen] = useState(
    // En una pantalla corriente, la hoja necesita más el espacio que el índice.
    () => window.innerWidth >= 1700,
  );
  const [isAddingFiles, setIsAddingFiles] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // El editor ordena el texto al cargarlo; solo cuenta como cambio lo que hace la persona.
  const hasInteractedRef = useRef(false);
  const markInteraction = () => {
    hasInteractedRef.current = true;
  };
  const editorRef = useRef<Editor | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback(
    async (files: File[], position?: number) => {
      const editor = editorRef.current;
      if (!editor || !files.length) return;
      hasInteractedRef.current = true;
      setIsAddingFiles(true);
      try {
        const saved = await onFiles(files);
        if (editor.isDestroyed || !saved.length) return;
        editor
          .chain()
          .focus(position)
          .insertContent([
            ...saved.flatMap(attachmentContent),
            { type: "paragraph" },
          ])
          .run();
      } finally {
        setIsAddingFiles(false);
      }
    },
    [onFiles],
  );
  const addFilesRef = useRef(addFiles);
  addFilesRef.current = addFiles;

  const editor = useEditor({
    extensions: visualEditorExtensions,
    content,
    contentType: "markdown",
    editable: !disabled,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: editorAttributes,
      handleDOMEvents: { click: (_view, event) => followLink(event) },
      handlePaste: (_view, event) => {
        const files = filesFrom(event.clipboardData);
        // Word y Excel copian texto junto con una imagen: ahí interesa el texto.
        if (!files.length || event.clipboardData?.getData("text/plain"))
          return false;
        void addFilesRef.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = filesFrom(event.dataTransfer);
        if (moved || !files.length) return false;
        event.preventDefault();
        const target = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        void addFilesRef.current(files, target?.pos);
        return true;
      },
    },
    onUpdate: ({ editor: current }) => {
      if (hasInteractedRef.current)
        onChangeRef.current(editorMarkdown(current));
    },
  });
  editorRef.current = editor;

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  useEffect(() => {
    const shell = shellRef.current;
    const pick = () => fileInputRef.current?.click();
    shell?.addEventListener(pickFilesEvent, pick);
    return () => shell?.removeEventListener(pickFilesEvent, pick);
  }, [editor]);

  useImperativeHandle(
    ref,
    () => ({
      addFiles,
    }),
    [addFiles],
  );

  if (!editor) {
    return <div className="rich-editor-loading">Preparando editor visual…</div>;
  }

  return (
    <div
      ref={shellRef}
      className="rich-editor-shell"
      onPointerDownCapture={markInteraction}
      onKeyDownCapture={markInteraction}
      onBeforeInputCapture={markInteraction}
      onPasteCapture={markInteraction}
      onDropCapture={markInteraction}
    >
      <input
        ref={fileInputRef}
        className="visually-hidden"
        type="file"
        multiple
        tabIndex={-1}
        aria-label="Seleccionar archivos para la nota"
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <FormattingToolbar
        editor={editor}
        disabled={disabled}
        isAddingFiles={isAddingFiles}
        onAddFiles={() => fileInputRef.current?.click()}
        outlineOpen={outlineOpen}
        onToggleOutline={() => setOutlineOpen((open) => !open)}
      />
      <div className="rich-editor-workspace">
        <div className="rich-editor-scroll">
          <EditorContent editor={editor} className="rich-editor-content" />
        </div>
        {outlineOpen && (
          <DocumentOutline
            editor={editor}
            onClose={() => setOutlineOpen(false)}
          />
        )}
      </div>
    </div>
  );
});
