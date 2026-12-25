export const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("es-CL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export const countWords = (value: string): number =>
  value.trim() ? value.trim().split(/\s+/u).length : 0;

export const formatDay = (value: string): string =>
  new Intl.DateTimeFormat("es-CL", { dateStyle: "medium" }).format(
    // Una fecha sin hora se lee como día local, no como medianoche UTC.
    new Date(value.length === 10 ? `${value}T12:00:00` : value),
  );

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString("es-CL", { maximumFractionDigits: 1 })} ${units[unit]}`;
};

export const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** Resumen legible: sin marcas Markdown, escapes ni entidades. */
export const cleanExcerpt = (excerpt: string | null): string =>
  (excerpt ?? "")
    .replace(/:::[\w=-]*/g, "")
    .replace(/^\s*(?:[-*+]|\d+\.|#{1,6}|>)\s+/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/(?<!\\)\[[ x]\] /gi, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\([\\`*_[\]~])/g, "$1")
    .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")
    .replace(/\*\*|__|~~|==|\+\+|`|\{\{[^}]*\}\}/g, "")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .trim();
