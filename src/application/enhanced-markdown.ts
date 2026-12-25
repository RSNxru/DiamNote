export type Alignment = "left" | "center" | "right" | "justify";
export type CalloutKind = "note" | "tip" | "remember" | "warning";
export type AccentTheme = "neutral" | "amber" | "blue" | "green" | "red";

export type MarkdownSegment =
  | { type: "markdown"; content: string }
  | { type: "alignment"; alignment: Alignment; content: string }
  | { type: "callout"; kind: CalloutKind; content: string }
  | { type: "table"; theme: AccentTheme; content: string }
  | { type: "divider"; theme: AccentTheme };

const directivePattern = /^:::(align|callout|table|divider)=([a-z]+)$/;
const accentThemes = ["neutral", "amber", "blue", "green", "red"];

export const parseEnhancedMarkdown = (content: string): MarkdownSegment[] => {
  const lines = content.split("\n");
  const segments: MarkdownSegment[] = [];
  let markdownBuffer: string[] = [];

  const flushMarkdown = () => {
    if (!markdownBuffer.length) return;
    segments.push({ type: "markdown", content: markdownBuffer.join("\n") });
    markdownBuffer = [];
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const match = directivePattern.exec(line.trim());
    if (!match) {
      markdownBuffer.push(line);
      continue;
    }

    let depth = 1;
    let closingIndex = -1;
    for (
      let candidateIndex = index + 1;
      candidateIndex < lines.length;
      candidateIndex += 1
    ) {
      const candidate = lines[candidateIndex]?.trim() ?? "";
      if (directivePattern.test(candidate)) depth += 1;
      if (candidate === ":::") depth -= 1;
      if (depth === 0) {
        closingIndex = candidateIndex;
        break;
      }
    }
    if (closingIndex === -1) {
      markdownBuffer.push(line);
      continue;
    }

    flushMarkdown();
    const contentInside = lines.slice(index + 1, closingIndex).join("\n");
    const directive = match[1];
    const value = match[2];
    if (
      directive === "align" &&
      ["left", "center", "right", "justify"].includes(value ?? "")
    ) {
      segments.push({
        type: "alignment",
        alignment: value as Alignment,
        content: contentInside,
      });
    } else if (
      directive === "callout" &&
      ["note", "tip", "remember", "warning"].includes(value ?? "")
    ) {
      segments.push({
        type: "callout",
        kind: value as CalloutKind,
        content: contentInside,
      });
    } else if (directive === "table" && accentThemes.includes(value ?? "")) {
      segments.push({
        type: "table",
        theme: value as AccentTheme,
        content: contentInside,
      });
    } else if (
      directive === "divider" &&
      accentThemes.includes(value ?? "") &&
      !contentInside.trim()
    ) {
      segments.push({ type: "divider", theme: value as AccentTheme });
    } else {
      markdownBuffer.push(line, ...lines.slice(index + 1, closingIndex + 1));
    }
    index = closingIndex;
  }

  flushMarkdown();
  return segments;
};

type MarkdownNode = {
  type: string;
  value?: string;
  url?: string;
  data?: {
    hName?: string;
    hProperties?: { style?: string };
  };
  children?: MarkdownNode[];
};

const customMarkedTextNodes = (value: string): MarkdownNode[] => {
  const result: MarkdownNode[] = [];
  const pattern =
    /\{\{color=(#[0-9a-fA-F]{6})\}\}(.+?)\{\{\/color\}\}|\{\{highlight=(#[0-9a-fA-F]{6})\}\}(.+?)\{\{\/highlight\}\}|==([^=\n]+)==|\+\+([^+\n]+)\+\+/g;
  let cursor = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index;
    if (index > cursor)
      result.push({ type: "text", value: value.slice(cursor, index) });
    const textColor = match[1];
    const highlightedColor = match[3];
    if (textColor) {
      result.push({
        type: "strong",
        data: {
          hName: "span",
          hProperties: { style: `color:${textColor}` },
        },
        children: [{ type: "text", value: match[2] ?? "" }],
      });
    } else if (highlightedColor) {
      result.push({
        type: "strong",
        data: {
          hName: "mark",
          hProperties: { style: `background-color:${highlightedColor}` },
        },
        children: [{ type: "text", value: match[4] ?? "" }],
      });
    } else {
      result.push({
        type: "strong",
        data: { hName: match[5] === undefined ? "u" : "mark" },
        children: [{ type: "text", value: match[5] ?? match[6] ?? "" }],
      });
    }
    cursor = index + match[0].length;
  }
  if (cursor < value.length)
    result.push({ type: "text", value: value.slice(cursor) });
  return result;
};

const transformHighlights = (node: MarkdownNode) => {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (
      child.type === "text" &&
      (child.value?.includes("==") ||
        child.value?.includes("++") ||
        child.value?.includes("{{color=") ||
        child.value?.includes("{{highlight="))
    ) {
      return customMarkedTextNodes(child.value);
    }
    transformHighlights(child);
    return child;
  });
};

export const remarkHighlight = () => (tree: MarkdownNode) => {
  transformHighlights(tree);
};

/** Prefijo interno con el que la vista previa reconoce un enlace a otra nota. */
export const wikiHref = "#nota/";

const wikiPattern = /\[\[((?:[^[\]|\n]|\[[^[\]\n]*\])+)(?:\|([^[\]\n]+))?\]\]/g;

const transformWikiLinks = (node: MarkdownNode) => {
  if (!node.children) return;
  node.children = node.children.flatMap((child) => {
    if (child.type !== "text" || !child.value?.includes("[[")) {
      transformWikiLinks(child);
      return child;
    }
    const value = child.value;
    const result: MarkdownNode[] = [];
    let cursor = 0;
    for (const match of value.matchAll(wikiPattern)) {
      if (match.index > cursor)
        result.push({ type: "text", value: value.slice(cursor, match.index) });
      const target = match[1]?.trim() ?? "";
      result.push({
        type: "link",
        url: `${wikiHref}${encodeURIComponent(target)}`,
        children: [{ type: "text", value: match[2]?.trim() || target }],
      });
      cursor = match.index + match[0].length;
    }
    if (cursor < value.length)
      result.push({ type: "text", value: value.slice(cursor) });
    return result;
  });
};

export const remarkWikiLinks = () => (tree: MarkdownNode) => {
  transformWikiLinks(tree);
};
