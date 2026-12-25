import {
  mergeAttributes,
  Node,
  nodeInputRule,
  nodePasteRule,
  type MarkdownToken,
} from "@tiptap/core";

// Admite un nivel de corchetes en el título: `[[Git [curso]]]`.
const wikiLinkSource =
  "\\[\\[((?:[^\\[\\]|\\n]|\\[[^\\[\\]\\n]*\\])+)(?:\\|([^\\[\\]\\n]+))?\\]\\]";

const attributes = (match: RegExpMatchArray | RegExpExecArray) => ({
  target: match[1]?.trim() ?? "",
  alias: match[2]?.trim() || null,
});

/** `[[Nota]]` o `[[Nota|texto]]` como una sola pieza dentro del texto. */
export const WikiLink = Node.create({
  name: "wikiLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      target: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-wiki-target"),
        renderHTML: (attrs) => ({ "data-wiki-target": attrs.target }),
      },
      alias: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-wiki-alias"),
        renderHTML: (attrs) =>
          attrs.alias ? { "data-wiki-alias": attrs.alias } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-wiki-target]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes({ class: "wiki-link", role: "link" }, HTMLAttributes),
      String(node.attrs.alias ?? node.attrs.target),
    ];
  },

  renderText: ({ node }) => String(node.attrs.alias ?? node.attrs.target),

  parseMarkdown: (token, helpers) =>
    helpers.createNode("wikiLink", {
      target: token.target,
      alias: token.alias,
    }),

  renderMarkdown: (node) => {
    const target = String(node.attrs?.target ?? "");
    const alias = node.attrs?.alias;
    return alias ? `[[${target}|${alias}]]` : `[[${target}]]`;
  },

  markdownTokenizer: {
    name: "wikiLink",
    level: "inline",
    start: (source) => source.indexOf("[["),
    tokenize(source): MarkdownToken | undefined {
      const match = new RegExp(`^${wikiLinkSource}`).exec(source);
      if (!match) return undefined;
      return { type: "wikiLink", raw: match[0], ...attributes(match) };
    },
  },

  addInputRules() {
    return [
      nodeInputRule({
        find: new RegExp(`${wikiLinkSource}$`),
        type: this.type,
        getAttributes: attributes,
      }),
    ];
  },

  addPasteRules() {
    return [
      nodePasteRule({
        find: new RegExp(wikiLinkSource, "g"),
        type: this.type,
        getAttributes: attributes,
      }),
    ];
  },
});
