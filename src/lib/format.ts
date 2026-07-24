export const formatDate = (value: string): string =>
  new Intl.DateTimeFormat("es-CL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export const countWords = (value: string): number =>
  value.trim() ? value.trim().split(/\s+/u).length : 0;
