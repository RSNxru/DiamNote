import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiEvent } from "@/domain/entities/ai";
import type { Course } from "@/domain/entities/course";
import { DomainError } from "@/domain/errors/domain-error";
import {
  aiRepository,
  attachmentRepository,
  courseRepository,
} from "@/lib/repositories";
import { useAiStore, withoutCitations } from "@/stores/ai-store";
import { useNotesStore } from "@/stores/notes-store";
import { registerSaveHandler, useUiStore } from "@/stores/ui-store";

const course: Course = {
  id: "c1",
  title: "Redes",
  description: "",
  provider: "",
  url: "",
  status: "active",
  startDate: null,
  dueDate: null,
  completedAt: null,
  folderId: null,
  modules: [],
  createdAt: "1",
  updatedAt: "1",
};

beforeEach(() => vi.restoreAllMocks());

describe("courses", () => {
  it("saves quick changes in order, each on top of the previous one", async () => {
    let version = 1;
    const update = vi
      .spyOn(courseRepository, "update")
      .mockImplementation(async (value) => {
        if (value.updatedAt !== String(version))
          throw new DomainError("CONFLICT", "Conflicto");
        version += 1;
        return { ...value, updatedAt: String(version) };
      });
    useNotesStore.setState({ courses: [course], error: null });
    const { updateCourse } = useNotesStore.getState();
    const current = () => useNotesStore.getState().courses[0]!;

    const first = updateCourse({ ...current(), provider: "Coursera" });
    const second = updateCourse({ ...current(), status: "done" });
    await Promise.all([first, second]);

    expect(update).toHaveBeenCalledTimes(2);
    expect(useNotesStore.getState().error).toBeNull();
    expect(current()).toMatchObject({
      provider: "Coursera",
      status: "done",
      updatedAt: "3",
    });
  });
});

describe("navigation", () => {
  it("stays in place when the open note could not be saved", async () => {
    useUiStore.setState({ view: "notes" });
    const unregister = registerSaveHandler(() => Promise.resolve(false));
    await useUiStore.getState().setView("brain");
    expect(useUiStore.getState().view).toBe("notes");
    unregister();
    await useUiStore.getState().setView("brain");
    expect(useUiStore.getState().view).toBe("brain");
  });
});

describe("AI conversation", () => {
  const answer = (...events: AiEvent[]) =>
    vi
      .spyOn(aiRepository, "ask")
      .mockImplementation(async (_input, onEvent) => events.forEach(onEvent));

  it("joins text and citations, and remembers earlier turns without them", async () => {
    useAiStore.setState({ turns: [] });
    const ask = answer(
      {
        type: "sources",
        sources: [
          { id: "n1", kind: "note", title: "Docker", truncated: false },
        ],
      },
      { type: "delta", text: "Es un contenedor." },
      { type: "citation", source: 0, text: "contenedor" },
      { type: "citation", source: 0, text: "contenedor" },
      { type: "done", truncated: false, cancelled: false },
    );
    await useAiStore.getState().ask("¿Qué es?", { kind: "vault" });
    const [turn] = useAiStore.getState().turns;
    expect(turn).toMatchObject({
      status: "done",
      answer: "Es un contenedor. [1](#fuente/0)",
    });
    expect(withoutCitations(turn!.answer)).toBe("Es un contenedor.");

    await useAiStore.getState().ask("¿Y luego?", { kind: "vault" });
    expect(ask.mock.calls[1]?.[0].history).toEqual([
      { question: "¿Qué es?", answer: "Es un contenedor." },
    ]);
    await useAiStore.getState().ask("Otra", { kind: "note", id: "n1" });
    expect(ask.mock.calls[2]?.[0].history).toEqual([]);
  });

  it("shows the reason when the question fails", async () => {
    useAiStore.setState({ turns: [], hasKey: true });
    vi.spyOn(aiRepository, "ask").mockRejectedValue(
      new DomainError("AI_KEY_MISSING", "Falta la clave."),
    );
    await useAiStore.getState().ask("Hola", { kind: "vault" });
    expect(useAiStore.getState().turns[0]).toMatchObject({
      status: "error",
      error: "Falta la clave.",
    });
    expect(useAiStore.getState().hasKey).toBe(false);
  });
});

describe("attachments", () => {
  it("escapes the path that goes into the address", () => {
    expect(attachmentRepository.url("/assets/a/mi guía.pdf")).toContain(
      "mi%20gu%C3%ADa.pdf",
    );
  });
});
