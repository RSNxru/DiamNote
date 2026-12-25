import {
  mergeAttributes,
  Node,
  ResizableNodeView,
  type Editor,
  type MarkdownToken,
} from "@tiptap/core";
import Heading from "@tiptap/extension-heading";
import Image from "@tiptap/extension-image";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { Color } from "@tiptap/extension-text-style";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import {
  parseImageMetadata,
  serializeImageMetadata,
  type ImageAlignment,
} from "@/application/image-metadata";
import { attachmentRepository } from "@/lib/repositories";
import { CollapsibleHeadings } from "@/components/editor/collapsible-headings";
import { EditorSuggestions } from "@/components/editor/editor-suggestions";
import { KnowledgeDecorations } from "@/components/editor/knowledge-decorations";
import { WikiLink } from "@/components/editor/wiki-link";
import {
  ColoredHighlight,
  ColoredHorizontalRule,
  MarkdownTextStyle,
  ThemedTable,
  ThemedTableView,
} from "@/components/editor/editor-formatting";

export type CalloutKind = "note" | "tip" | "remember" | "warning";
export type TextAlignment = "left" | "center" | "right" | "justify";

const calloutKinds = new Set<CalloutKind>([
  "note",
  "tip",
  "remember",
  "warning",
]);
const imageAlignments = new Set<ImageAlignment>(["left", "center", "right"]);
const textAlignments = new Set<TextAlignment>([
  "left",
  "center",
  "right",
  "justify",
]);
const emptyParagraphMarkdown = "&nbsp;";

const withMarkdownAlignment = (
  markdown: string,
  candidate: unknown,
): string => {
  const alignment = textAlignments.has(candidate as TextAlignment)
    ? (candidate as TextAlignment)
    : "left";
  if (alignment === "left" || !markdown) return markdown;
  return `:::align=${alignment}\n${markdown}\n:::`;
};

const AlignedParagraph = Paragraph.extend({
  renderMarkdown: (node, helpers, context) => {
    if (!node) return "";
    const content = Array.isArray(node.content) ? node.content : [];
    let markdown: string;

    if (content.length === 0) {
      const previousContent = Array.isArray(context?.previousNode?.content)
        ? context.previousNode.content
        : [];
      markdown =
        context?.previousNode?.type === "paragraph" &&
        previousContent.length === 0
          ? emptyParagraphMarkdown
          : "";
    } else {
      markdown = helpers.renderChildren(content);
    }

    return withMarkdownAlignment(markdown, node.attrs?.textAlign);
  },
});

const AlignedHeading = Heading.extend({
  renderMarkdown: (node, helpers) => {
    const level = Number(node.attrs?.level) || 1;
    const markdown = `${"#".repeat(level)} ${helpers.renderChildren(node.content ?? [])}`;
    return withMarkdownAlignment(markdown, node.attrs?.textAlign);
  },
});

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: "note",
        parseHTML: (element) => element.getAttribute("data-callout-kind"),
        renderHTML: (attributes) => ({
          "data-callout-kind": attributes.kind,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "aside[data-callout-kind]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "aside",
      mergeAttributes({ class: "rich-callout" }, HTMLAttributes),
      0,
    ];
  },

  parseMarkdown: (token, helpers) => {
    const kind = calloutKinds.has(token.kind) ? token.kind : "note";
    const parseChildren = helpers.parseBlockChildren ?? helpers.parseChildren;
    return helpers.createNode(
      "callout",
      { kind },
      parseChildren(token.tokens ?? []),
    );
  },

  renderMarkdown: (node, helpers) => {
    const candidateKind = node.attrs?.kind;
    const kind = calloutKinds.has(candidateKind) ? candidateKind : "note";
    const body = helpers.renderChildren(node.content ?? []).trimEnd();
    return `:::callout=${kind}\n${body}\n:::\n\n`;
  },

  markdownTokenizer: {
    name: "callout",
    level: "block",
    start: (source) => source.indexOf(":::callout="),
    tokenize(source, _tokens, lexer): MarkdownToken | undefined {
      const match =
        /^:::callout=(note|tip|remember|warning)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(
          source,
        );
      if (!match) return undefined;
      return {
        type: "callout",
        raw: match[0],
        kind: match[1],
        tokens: lexer.blockTokens(match[2] ?? ""),
      };
    },
  },
});

const LegacyAlignmentBlock = Node.create({
  name: "alignmentBlock",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      alignment: {
        default: "left",
        parseHTML: (element) => element.getAttribute("data-text-alignment"),
        renderHTML: (attributes) => ({
          "data-text-alignment": attributes.alignment,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "section[data-text-alignment]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "section",
      mergeAttributes({ class: "rich-alignment" }, HTMLAttributes),
      0,
    ];
  },

  parseMarkdown: (token, helpers) => {
    const alignment = textAlignments.has(token.alignment)
      ? (token.alignment as TextAlignment)
      : "left";
    const parseChildren = helpers.parseBlockChildren ?? helpers.parseChildren;
    return parseChildren(token.tokens ?? []).map((child) =>
      child.type === "paragraph" || child.type === "heading"
        ? {
            ...child,
            attrs: { ...child.attrs, textAlign: alignment },
          }
        : child,
    );
  },

  markdownTokenizer: {
    name: "alignmentBlock",
    level: "block",
    start: (source) => source.indexOf(":::align="),
    tokenize(source, _tokens, lexer): MarkdownToken | undefined {
      const match =
        /^:::align=(left|center|right|justify)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(
          source,
        );
      if (!match) return undefined;
      return {
        type: "alignmentBlock",
        raw: match[0],
        alignment: match[1],
        tokens: lexer.blockTokens(match[2] ?? ""),
      };
    },
  },
});

const isRemoteImage = (source: string) => /^https?:\/\//i.test(source);

const DiamnoteImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "center",
        parseHTML: (element) =>
          element.getAttribute("data-image-align") ?? "center",
        renderHTML: (attributes) => ({
          "data-image-align": attributes.align,
        }),
      },
    };
  },

  parseMarkdown: (token, helpers) => {
    const metadata = parseImageMetadata(token.title);
    return helpers.createNode("image", {
      src: token.href,
      alt: token.text,
      title: metadata.originalTitle,
      width: metadata.width,
      height: metadata.height,
      align: metadata.align,
    });
  },

  renderMarkdown: (node) => {
    const source = node.attrs?.src ?? "";
    const alt = node.attrs?.alt ?? "";
    const candidateAlignment = node.attrs?.align;
    const title = serializeImageMetadata({
      align: imageAlignments.has(candidateAlignment)
        ? candidateAlignment
        : "center",
      width: typeof node.attrs?.width === "number" ? node.attrs.width : null,
      height: typeof node.attrs?.height === "number" ? node.attrs.height : null,
      originalTitle: node.attrs?.title || null,
    });
    return `![${alt}](${source} "${title}")`;
  },

  addNodeView() {
    return ({ node, getPos, HTMLAttributes, editor }) => {
      const image = document.createElement("img");
      image.className = "rich-note-image";
      image.draggable = false;
      image.alt = node.attrs.alt ?? "";

      const mergedAttributes = mergeAttributes(
        this.options.HTMLAttributes,
        HTMLAttributes,
      );
      Object.entries(mergedAttributes).forEach(([key, value]) => {
        if (
          value != null &&
          !["src", "width", "height", "data-image-align"].includes(key)
        ) {
          image.setAttribute(key, String(value));
        }
      });

      let currentSource = "";
      const loadSource = (source: string) => {
        currentSource = source;
        const resolved = source.startsWith("/assets/")
          ? attachmentRepository.url(source)
          : isRemoteImage(source)
            ? source
            : "";
        container.dataset.loadState = resolved ? "loading" : "error";
        if (resolved) image.src = resolved;
        else image.removeAttribute("src");
      };

      const nodeView = new ResizableNodeView({
        element: image,
        editor,
        node,
        getPos,
        onResize: (width, height) => {
          image.style.width = `${width}px`;
          image.style.height = `${height}px`;
        },
        onCommit: (width, height) => {
          const position = getPos();
          if (position === undefined) return;
          editor
            .chain()
            .setNodeSelection(position)
            .updateAttributes("image", { width, height })
            .run();
        },
        onUpdate: (updatedNode) => {
          if (updatedNode.type.name !== "image") return false;
          container.dataset.align = imageAlignments.has(updatedNode.attrs.align)
            ? updatedNode.attrs.align
            : "center";
          image.alt = updatedNode.attrs.alt ?? "";
          image.style.width = updatedNode.attrs.width
            ? `${updatedNode.attrs.width}px`
            : "";
          image.style.height = updatedNode.attrs.height
            ? `${updatedNode.attrs.height}px`
            : "auto";
          if (updatedNode.attrs.src !== currentSource) {
            loadSource(updatedNode.attrs.src ?? "");
          }
          return true;
        },
        options: {
          directions: ["bottom-right", "bottom-left", "top-right", "top-left"],
          min: { width: 80, height: 60 },
          preserveAspectRatio: true,
          className: {
            container: "diamnote-image-node",
            wrapper: "diamnote-image-wrapper",
            handle: "diamnote-image-handle",
            resizing: "is-resizing",
          },
        },
      });

      const container = nodeView.dom as HTMLElement;
      container.dataset.align = imageAlignments.has(node.attrs.align)
        ? node.attrs.align
        : "center";
      image.addEventListener("load", () => {
        container.dataset.loadState = "ready";
      });
      image.addEventListener("error", () => {
        container.dataset.loadState = "error";
      });
      image.addEventListener("click", () => {
        const position = getPos();
        if (position !== undefined) editor.commands.setNodeSelection(position);
      });
      loadSource(node.attrs.src ?? "");
      return nodeView;
    };
  },
});

export const visualEditorExtensions = [
  StarterKit.configure({
    heading: false,
    horizontalRule: false,
    paragraph: false,
    link: {
      openOnClick: false,
      enableClickSelection: true,
      defaultProtocol: "https",
    },
  }),
  AlignedParagraph,
  AlignedHeading.configure({ levels: [1, 2, 3] }),
  TextAlign.configure({
    types: ["paragraph", "heading"],
    alignments: ["left", "center", "right", "justify"],
  }),
  TableKit.configure({
    table: false,
  }),
  ThemedTable.configure({
    resizable: true,
    lastColumnResizable: true,
    allowTableNodeSelection: true,
    View: ThemedTableView,
  }),
  TaskList,
  TaskItem.configure({
    nested: true,
    a11y: {
      checkboxLabel: (node, checked) =>
        `${checked ? "Desmarcar" : "Marcar"} tarea: ${node.textContent || "sin texto"}`,
    },
  }),
  MarkdownTextStyle,
  Color,
  ColoredHighlight,
  ColoredHorizontalRule,
  Placeholder.configure({
    placeholder: ({ node }) =>
      node.type.name === "heading"
        ? "Escribe un título…"
        : "Escribe aquí. Usa / para insertar y [[ para enlazar notas…",
  }),
  Callout,
  LegacyAlignmentBlock,
  CollapsibleHeadings,
  DiamnoteImage,
  WikiLink,
  KnowledgeDecorations,
  EditorSuggestions,
  Markdown,
];

/** Markdown de la nota; las etiquetas conservan su guion bajo sin escapar. */
export const editorMarkdown = (editor: Editor): string =>
  editor
    .getMarkdown()
    .replace(/(?<=^|[\s(])#(?:[\p{L}\p{N}/_-]|\\_)+/gu, (tag) =>
      tag.replaceAll("\\_", "_"),
    );
