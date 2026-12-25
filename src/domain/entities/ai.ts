export const aiModels = [
  {
    id: "claude-opus-5-6",
    label: "Opus 5.6 — el más capaz",
  },
  {
    id: "claude-sonnet-5-6",
    label: "Sonnet 5.6 — equilibrado",
  },
  {
    id: "claude-haiku-5-5",
    label: "Haiku 5.5 — rápido y económico",
  },
] as const;

export type AiModel = (typeof aiModels)[number]["id"];

export type AiScope =
  | { kind: "vault" }
  | { kind: "note"; id: string }
  | { kind: "course"; id: string };

export type AiSource = {
  kind: "note" | "attachment" | "course";
  id: string;
  title: string;
  truncated: boolean;
};

export type AiEvent =
  | { type: "sources"; sources: AiSource[] }
  | { type: "delta"; text: string }
  | { type: "citation"; source: number; text: string }
  | { type: "done"; truncated: boolean; cancelled: boolean };

export type AiRequest = {
  requestId: string;
  question: string;
  scope: AiScope;
  history: { question: string; answer: string }[];
  model: AiModel;
};
