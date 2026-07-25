import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { DocumentOutline } from "@/components/editor/DocumentOutline";
import { FormattingToolbar } from "@/components/editor/FormattingToolbar";
import { visualEditorExtensions } from "@/components/editor/editor-extensions";

export type RichTextEditorHandle = {
  insertImage: (markdownPath: string, altText: string) => boolean;
};

type RichTextEditorProps = {
  content: string;
  disabled: boolean;
  isAddingImage: boolean;
  onChange: (markdown: string) => void;
  onAddImage: () => void;
};

const editorAttributes = {
  class: "rich-document",
  "aria-label": "Contenido de la nota",
};

export const RichTextEditor = forwardRef<
  RichTextEditorHandle,
  RichTextEditorProps
>(function RichTextEditor(
  { content, disabled, isAddingImage, onChange, onAddImage },
  ref,
) {
  const [outlineOpen, setOutlineOpen] = useState(true);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: visualEditorExtensions,
    content,
    contentType: "markdown",
    editable: !disabled,
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: editorAttributes },
    onUpdate: ({ editor: current }) => {
      onChangeRef.current(current.getMarkdown());
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  useImperativeHandle(
    ref,
    () => ({
      insertImage: (markdownPath, altText) =>
        editor
          ?.chain()
          .focus()
          .insertContent({
            type: "image",
            attrs: {
              src: markdownPath,
              alt: altText,
              align: "center",
            },
          })
          .run() ?? false,
    }),
    [editor],
  );

  if (!editor) {
    return <div className="rich-editor-loading">Preparando editor visual…</div>;
  }

  return (
    <div className="rich-editor-shell">
      <FormattingToolbar
        editor={editor}
        disabled={disabled}
        isAddingImage={isAddingImage}
        onAddImage={onAddImage}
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
