import { create } from "zustand";
import type { AiEvent, AiScope, AiSource } from "@/domain/entities/ai";
import { DomainError, errorMessage } from "@/domain/errors/domain-error";
import { aiRepository } from "@/lib/repositories";
import { useSettingsStore } from "@/stores/settings-store";

export type AiTurn = {
  id: string;
  question: string;
  scope: AiScope;
  /** Markdown con las citas como `[1](#fuente/0)`. */
  answer: string;
  sources: AiSource[];
  status: "thinking" | "writing" | "done" | "cancelled" | "error";
  truncated: boolean;
  error: string | null;
};

type AiState = {
  hasKey: boolean | null;
  turns: AiTurn[];
  checkKey: () => Promise<void>;
  /** Guarda la clave solo si Claude la acepta. */
  saveKey: (key: string) => Promise<void>;
  removeKey: () => Promise<void>;
  ask: (question: string, scope: AiScope) => Promise<void>;
  cancel: () => void;
  clear: () => void;
};

export const sourceHref = "#fuente/";
const citationPattern = /\s?\[\d+\]\(#fuente\/\d+\)/g;

export const withoutCitations = (answer: string): string =>
  answer.replace(citationPattern, "");

const isRunning = (turn: AiTurn | undefined): turn is AiTurn =>
  turn?.status === "thinking" || turn?.status === "writing";

const sameScope = (a: AiScope, b: AiScope): boolean =>
  a.kind === b.kind && ("id" in a ? a.id : "") === ("id" in b ? b.id : "");

export const useAiStore = create<AiState>((set, get) => {
  const change = (id: string, patch: (turn: AiTurn) => Partial<AiTurn>) =>
    set((state) => ({
      turns: state.turns.map((turn) =>
        turn.id === id ? { ...turn, ...patch(turn) } : turn,
      ),
    }));

  return {
    hasKey: null,
    turns: [],

    checkKey: async () => {
      try {
        set({ hasKey: await aiRepository.hasKey() });
      } catch {
        set({ hasKey: false });
      }
    },
    saveKey: async (key) => {
      const isFirst = !get().hasKey;
      await aiRepository.setKey(key);
      try {
        await aiRepository.testKey();
      } catch (error) {
        // Una clave nueva que no sirve no se queda guardada.
        if (isFirst) await aiRepository.deleteKey();
        throw error;
      }
      set({ hasKey: true });
    },
    removeKey: async () => {
      await aiRepository.deleteKey();
      set({ hasKey: false });
    },

    ask: async (question, scope) => {
      const text = question.trim();
      if (!text || isRunning(get().turns.at(-1))) return;
      const id = crypto.randomUUID();
      // Solo sirve de contexto lo conversado sobre las mismas notas.
      const history = get()
        .turns.filter(
          (turn) => sameScope(turn.scope, scope) && turn.status === "done",
        )
        .slice(-6)
        .map((turn) => ({
          question: turn.question,
          answer: withoutCitations(turn.answer),
        }));
      set((state) => ({
        turns: [
          ...state.turns,
          {
            id,
            question: text,
            scope,
            answer: "",
            sources: [],
            status: "thinking",
            truncated: false,
            error: null,
          },
        ],
      }));

      // Se junta el texto unos milisegundos para no redibujar en cada palabra.
      let pending = "";
      let timer: ReturnType<typeof setTimeout> | null = null;
      const flush = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        if (!pending) return;
        const chunk = pending;
        pending = "";
        change(id, (turn) => ({
          answer: turn.answer + chunk,
          status: "writing",
        }));
      };
      let lastCitation = -1;
      const onEvent = (event: AiEvent) => {
        if (event.type === "sources") {
          change(id, () => ({ sources: event.sources }));
        } else if (event.type === "delta") {
          pending += event.text;
          lastCitation = -1;
          timer ??= setTimeout(flush, 60);
        } else if (event.type === "citation") {
          if (event.source === lastCitation) return;
          lastCitation = event.source;
          pending += ` [${event.source + 1}](${sourceHref}${event.source})`;
          timer ??= setTimeout(flush, 60);
        } else {
          flush();
          change(id, () => ({
            status: event.cancelled ? "cancelled" : "done",
            truncated: event.truncated,
          }));
        }
      };

      try {
        await aiRepository.ask(
          {
            requestId: id,
            question: text,
            scope,
            history,
            model: useSettingsStore.getState().settings.aiModel,
          },
          onEvent,
        );
      } catch (error) {
        flush();
        if (error instanceof DomainError && error.code === "AI_KEY_MISSING")
          set({ hasKey: false });
        change(id, () => ({ status: "error", error: errorMessage(error) }));
      }
    },

    cancel: () => {
      const turn = get().turns.at(-1);
      if (isRunning(turn))
        void aiRepository.cancel(turn.id).catch(() => undefined);
    },
    clear: () => {
      get().cancel();
      set({ turns: [] });
    },
  };
});
