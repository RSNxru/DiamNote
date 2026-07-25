import type { JSONContent, MarkdownToken } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import {
  Table,
  TableView,
  renderTableToMarkdown,
} from "@tiptap/extension-table";
import { TextStyle } from "@tiptap/extension-text-style";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

export const accentThemes = [
  "neutral",
  "amber",
  "blue",
  "green",
  "red",
] as const;

export type AccentTheme = (typeof accentThemes)[number];

const accentThemeSet = new Set<AccentTheme>(accentThemes);
const hexColorPattern = /^#[0-9a-f]{6}$/i;

const normalizeAccentTheme = (candidate: unknown): AccentTheme =>
  accentThemeSet.has(candidate as AccentTheme)
    ? (candidate as AccentTheme)
    : "neutral";

const normalizeHexColor = (candidate: unknown): string | null =>
  typeof candidate === "string" && hexColorPattern.test(candidate)
    ? candidate.toLowerCase()
    : null;

export const MarkdownTextStyle = TextStyle.extend({
  renderMarkdown: (node, helpers) => {
    const color = normalizeHexColor(node.attrs?.color);
    const content = helpers.renderChildren(node.content ?? []);
    return color ? `{{color=${color}}}${content}{{/color}}` : content;
  },

  parseMarkdown: (token, helpers) =>
    helpers.applyMark("textStyle", helpers.parseInline(token.tokens ?? []), {
      color: normalizeHexColor(token.color),
    }),

  markdownTokenizer: {
    name: "textStyle",
    level: "inline",
    start: (source) => source.indexOf("{{color="),
    tokenize(source, _tokens, lexer): MarkdownToken | undefined {
      const match =
        /^\{\{color=(#[0-9a-fA-F]{6})\}\}([\s\S]+?)\{\{\/color\}\}/.exec(
          source,
        );
      if (!match) return undefined;
      return {
        type: "textStyle",
        raw: match[0],
        color: match[1]?.toLowerCase(),
        tokens: lexer.inlineTokens(match[2] ?? ""),
      };
    },
  },
});

export const ColoredHighlight = Highlight.extend({
  renderMarkdown: (node, helpers) => {
    const color = normalizeHexColor(node.attrs?.color);
    const content = helpers.renderChildren(node.content ?? []);
    return color
      ? `{{highlight=${color}}}${content}{{/highlight}}`
      : `==${content}==`;
  },

  parseMarkdown: (token, helpers) =>
    helpers.applyMark("highlight", helpers.parseInline(token.tokens ?? []), {
      color: normalizeHexColor(token.color),
    }),

  markdownTokenizer: {
    name: "highlight",
    level: "inline",
    start: (source) => {
      const classic = source.indexOf("==");
      const colored = source.indexOf("{{highlight=");
      if (classic === -1) return colored;
      if (colored === -1) return classic;
      return Math.min(classic, colored);
    },
    tokenize(source, _tokens, lexer): MarkdownToken | undefined {
      const colored =
        /^\{\{highlight=(#[0-9a-fA-F]{6})\}\}([\s\S]+?)\{\{\/highlight\}\}/.exec(
          source,
        );
      if (colored) {
        return {
          type: "highlight",
          raw: colored[0],
          color: colored[1]?.toLowerCase(),
          tokens: lexer.inlineTokens(colored[2] ?? ""),
        };
      }

      const classic = /^(==)([^=]+)(==)/.exec(source);
      if (!classic) return undefined;
      const content = classic[2]?.trim() ?? "";
      return {
        type: "highlight",
        raw: classic[0],
        color: null,
        tokens: lexer.inlineTokens(content),
      };
    },
  },
}).configure({ multicolor: true });

export const ColoredHorizontalRule = HorizontalRule.extend({
  addAttributes() {
    return {
      color: {
        default: "neutral",
        parseHTML: (element) =>
          normalizeAccentTheme(element.getAttribute("data-divider-color")),
        renderHTML: (attributes) => ({
          "data-divider-color": normalizeAccentTheme(attributes.color),
        }),
      },
    };
  },

  parseMarkdown: (token, helpers) =>
    helpers.createNode("horizontalRule", {
      color: normalizeAccentTheme(token.color),
    }),

  renderMarkdown: (node) => {
    const color = normalizeAccentTheme(node.attrs?.color);
    return color === "neutral" ? "---" : `:::divider=${color}\n:::`;
  },

  markdownTokenizer: {
    name: "hr",
    level: "block",
    start: (source) => source.indexOf(":::divider="),
    tokenize(source): MarkdownToken | undefined {
      const match =
        /^:::divider=(neutral|amber|blue|green|red)[ \t]*\n:::[ \t]*(?:\n|$)/.exec(
          source,
        );
      if (!match) return undefined;
      return {
        type: "hr",
        raw: match[0],
        color: normalizeAccentTheme(match[1]),
      };
    },
  },
});

type MarkdownTableCellToken = {
  align?: string | null;
  tokens?: MarkdownToken[];
};

type MarkdownTableToken = MarkdownToken & {
  align?: Array<string | null>;
  header?: MarkdownTableCellToken[];
  rows?: MarkdownTableCellToken[][];
  theme?: unknown;
};

const createTableCell = (
  helpers: Parameters<NonNullable<typeof Table.config.parseMarkdown>>[1],
  type: "tableHeader" | "tableCell",
  cell: MarkdownTableCellToken,
  alignment: string | null | undefined,
): JSONContent => {
  const align = ["left", "center", "right"].includes(alignment ?? "")
    ? alignment
    : null;
  return helpers.createNode(type, align ? { align } : {}, [
    {
      type: "paragraph",
      content: helpers.parseInline(cell.tokens ?? []),
    },
  ]);
};

export class ThemedTableView extends TableView {
  constructor(
    node: ProseMirrorNode,
    cellMinWidth: number,
    view?: EditorView,
    HTMLAttributes: Record<string, unknown> = {},
  ) {
    super(node, cellMinWidth, view, HTMLAttributes);
    this.applyTheme(node);
  }

  update(node: ProseMirrorNode) {
    if (!super.update(node)) return false;
    this.applyTheme(node);
    return true;
  }

  private applyTheme(node: ProseMirrorNode) {
    this.table.dataset.tableTheme = normalizeAccentTheme(node.attrs.theme);
  }
}

export const ThemedTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      theme: {
        default: "neutral",
        parseHTML: (element) =>
          normalizeAccentTheme(element.getAttribute("data-table-theme")),
        renderHTML: (attributes) => ({
          "data-table-theme": normalizeAccentTheme(attributes.theme),
        }),
      },
    };
  },

  parseMarkdown: (rawToken, helpers) => {
    const token = rawToken as MarkdownTableToken;
    const alignments = token.align ?? [];
    const rows: JSONContent[] = [];

    if (token.header) {
      rows.push(
        helpers.createNode(
          "tableRow",
          {},
          token.header.map((cell, index) =>
            createTableCell(
              helpers,
              "tableHeader",
              cell,
              alignments[index] ?? cell.align,
            ),
          ),
        ),
      );
    }

    token.rows?.forEach((row) => {
      rows.push(
        helpers.createNode(
          "tableRow",
          {},
          row.map((cell, index) =>
            createTableCell(
              helpers,
              "tableCell",
              cell,
              alignments[index] ?? cell.align,
            ),
          ),
        ),
      );
    });

    return helpers.createNode(
      "table",
      { theme: normalizeAccentTheme(token.theme) },
      rows,
    );
  },

  renderMarkdown: (node, helpers) => {
    const markdown = renderTableToMarkdown(node, helpers).trimEnd();
    const theme = normalizeAccentTheme(node.attrs?.theme);
    return theme === "neutral"
      ? `${markdown}\n\n`
      : `:::table=${theme}\n${markdown}\n:::\n\n`;
  },

  markdownTokenizer: {
    name: "table",
    level: "block",
    start: (source) => source.indexOf(":::table="),
    tokenize(source, _tokens, lexer): MarkdownToken | undefined {
      const match =
        /^:::table=(neutral|amber|blue|green|red)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(
          source,
        );
      if (!match) return undefined;
      const table = lexer.blockTokens(match[2] ?? "")[0] as
        MarkdownTableToken | undefined;
      if (table?.type !== "table") return undefined;
      return {
        ...table,
        raw: match[0],
        theme: normalizeAccentTheme(match[1]),
      };
    },
  },
});
