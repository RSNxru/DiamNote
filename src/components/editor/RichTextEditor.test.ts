import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import {
  editorMarkdown,
  visualEditorExtensions,
} from "@/components/editor/editor-extensions";

const activeEditors: Editor[] = [];

const createEditor = (content = "") => {
  const editor = new Editor({
    extensions: visualEditorExtensions,
    content,
    contentType: "markdown",
  });
  activeEditors.push(editor);
  return editor;
};

afterEach(() => {
  activeEditors.splice(0).forEach((editor) => editor.destroy());
});

describe("visual Markdown editor", () => {
  it("keeps bold active while new text is written and serializes it as Markdown", () => {
    const editor = createEditor();
    editor.chain().focus().toggleBold().insertContent("Texto visual").run();

    expect(editor.getHTML()).toContain("<strong>Texto visual</strong>");
    expect(editor.getMarkdown().trim()).toBe("**Texto visual**");
    expect(editor.getHTML()).not.toContain("**");
  });

  it("round-trips visual callouts and alignment directives", () => {
    const markdown = [
      ":::callout=tip",
      "Un consejo **importante**.",
      ":::",
      "",
      ":::align=center",
      "Texto centrado",
      ":::",
    ].join("\n");
    const editor = createEditor(markdown);

    expect(editor.getHTML()).toContain('data-callout-kind="tip"');
    expect(editor.getHTML()).toContain('style="text-align: center;"');
    expect(editor.getHTML()).not.toContain(":::callout");
    expect(editor.getMarkdown()).toContain(":::callout=tip");
    expect(editor.getMarkdown()).toContain(":::align=center");
  });

  it("formats only the paragraph containing the cursor", () => {
    const editor = createEditor("Primero\n\nSegundo\n\nTercero");
    let secondPosition = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.isText && node.text === "Segundo") secondPosition = position + 2;
    });

    editor
      .chain()
      .setTextSelection(secondPosition)
      .setHeading({ level: 2 })
      .setTextAlign("center")
      .run();

    expect(editor.getJSON().content?.map((node) => node.type)).toEqual([
      "paragraph",
      "heading",
      "paragraph",
    ]);
    expect(editor.getJSON().content?.[1]?.attrs).toMatchObject({
      level: 2,
      textAlign: "center",
    });
    expect(editor.getJSON().content?.[0]?.attrs?.textAlign).not.toBe("center");
    expect(editor.getJSON().content?.[2]?.attrs?.textAlign).not.toBe("center");
    expect(editor.getMarkdown()).toContain(
      "Primero\n\n:::align=center\n## Segundo\n:::\n\nTercero",
    );
  });

  it("turns every selected paragraph into its own task item", () => {
    const editor = createEditor("Fuera\n\nTarea uno\n\nTarea dos");
    let selectionFrom = 0;
    let selectionTo = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.isText && node.text === "Tarea uno") selectionFrom = position;
      if (node.isText && node.text === "Tarea dos") {
        selectionTo = position + node.nodeSize;
      }
    });

    editor
      .chain()
      .setTextSelection({ from: selectionFrom, to: selectionTo })
      .toggleTaskList()
      .run();

    const document = editor.getJSON();
    expect(document.content?.[0]?.type).toBe("paragraph");
    expect(document.content?.[1]?.type).toBe("taskList");
    expect(document.content?.[1]?.content).toHaveLength(2);
    expect(editor.getMarkdown()).toContain("- [ ] Tarea uno\n- [ ] Tarea dos");
  });

  it("parses task items as interactive checkbox nodes", () => {
    const editor = createEditor("- [ ] Pendiente\n- [x] Terminada");
    const html = editor.getHTML();

    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-checked="false"');
    expect(html).toContain('data-checked="true"');
    expect(editor.getMarkdown()).toContain("- [ ] Pendiente");
    expect(editor.getMarkdown()).toContain("- [x] Terminada");
  });

  it("preserves image size and alignment as readable Markdown metadata", () => {
    const editor = createEditor();
    const markdown =
      '![Mapa](/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7/mapa.png "diamnote:align=right&width=640&height=360")';
    const parsed = editor.markdown?.parse(markdown);
    const image = parsed?.content?.[0];

    expect(image?.attrs).toMatchObject({
      align: "right",
      width: 640,
      height: 360,
    });
    expect(editor.markdown?.serialize(parsed ?? {})).toContain(
      "diamnote:align=right&width=640&height=360",
    );
  });

  it("inserts and edits a Markdown table", () => {
    const editor = createEditor();

    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 2, withHeaderRow: true })
      .run();

    expect(editor.isActive("table")).toBe(true);
    expect(
      editor.getJSON().content?.some((node) => node.type === "table"),
    ).toBe(true);
    expect(editor.getMarkdown()).toContain("| --- | --- |");
  });

  it("serializes common inline formatting and links without proprietary JSON", () => {
    const editor = createEditor("Texto");
    editor.commands.selectAll();
    editor
      .chain()
      .toggleUnderline()
      .toggleStrike()
      .setLink({ href: "https://example.com" })
      .run();

    expect(editor.getMarkdown().trim()).toBe(
      "[~~++Texto++~~](https://example.com)",
    );
  });

  it("round-trips text and highlight colors as readable Markdown", () => {
    const editor = createEditor("Texto");
    editor.commands.selectAll();
    editor.chain().setColor("#b45309").setHighlight({ color: "#fde68a" }).run();

    const markdown = editor.getMarkdown();
    expect(markdown).toContain("{{color=#b45309}}");
    expect(markdown).toContain("{{highlight=#fde68a}}");

    const restored = createEditor(markdown);
    const restoredJson = JSON.stringify(restored.getJSON());
    expect(restoredJson).toContain('"color":"#b45309"');
    expect(restoredJson).toContain('"color":"#fde68a"');
  });

  it("preserves divider and table themes in Markdown directives", () => {
    const markdown = [
      ":::divider=amber",
      ":::",
      "",
      ":::table=blue",
      "| Tema | Estado |",
      "| --- | --- |",
      "| Editor | Listo |",
      ":::",
    ].join("\n");
    const editor = createEditor(markdown);

    expect(editor.getHTML()).toContain('data-divider-color="amber"');
    expect(editor.getHTML()).toContain('data-table-theme="blue"');
    expect(editor.getMarkdown()).toContain(":::divider=amber");
    expect(editor.getMarkdown()).toContain(":::table=blue");

    let dividerPosition = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "horizontalRule") dividerPosition = position;
    });
    editor
      .chain()
      .setNodeSelection(dividerPosition)
      .updateAttributes("horizontalRule", { color: "red" })
      .run();
    expect(editor.getMarkdown()).toContain(":::divider=red");
  });

  it("collapses a heading section without changing its Markdown content", () => {
    const editor = createEditor(
      "# Principal\n\nContenido\n\n## Detalle\n\nDato",
    );
    const before = editor.getMarkdown();
    let headingPosition = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "heading" && node.attrs.level === 1) {
        headingPosition = position;
      }
    });

    editor.commands.toggleHeadingSection(headingPosition);

    expect(editor.getMarkdown()).toBe(before);
    expect(editor.getHTML()).toContain("Contenido");
  });

  it("round-trips note links and inline tags without escaping them", () => {
    const markdown =
      "Ver [[Docker]] y [[Redes_TCP|las redes]] con #base_de_datos y #dev/ops";
    const editor = createEditor(markdown);
    expect(editor.getHTML()).toContain('data-wiki-target="Docker"');
    expect(editor.getText()).toContain("las redes");
    expect(editorMarkdown(editor).trim()).toBe(markdown);
  });

  it("does not turn code into note links", () => {
    const markdown = "Escribe `[[Nota]]` para enlazar";
    const editor = createEditor(markdown);
    expect(editor.getHTML()).not.toContain("data-wiki-target");
    expect(editorMarkdown(editor).trim()).toBe(markdown);
  });

  it("round-trips links to attached files", () => {
    const markdown =
      "[Guía 1.pdf](/assets/c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7/guia.pdf)";
    expect(editorMarkdown(createEditor(markdown)).trim()).toBe(markdown);
  });
});
