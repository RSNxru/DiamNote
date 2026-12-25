import { forwardRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "@/domain/entities/note";
import { NoteEditor } from "@/components/editor/NoteEditor";
import { DomainError } from "@/domain/errors/domain-error";
import { savePending } from "@/stores/ui-store";

const mocks = vi.hoisted(() => ({
  updateNote: vi.fn(),
  toggleFavorite: vi.fn(),
  trashNote: vi.fn(),
  addAttachments: vi.fn(),
}));

vi.mock("@/components/editor/RichTextEditor", () => ({
  RichTextEditor: forwardRef<
    unknown,
    { content: string; onChange: (value: string) => void }
  >(function RichTextEditorMock({ content, onChange }) {
    return (
      <textarea
        aria-label="Contenido visual simulado"
        value={content}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }),
}));

vi.mock("@/stores/notes-store", () => ({
  useNotesStore: (selector: (state: typeof mocks) => unknown) =>
    selector(mocks),
}));

const note: Note = {
  id: "c570f0e9-b4e4-4e0f-bb2f-1f4b056c65c7",
  title: "Original",
  relativePath: "original-c570f0e9.md",
  folderId: null,
  content: "Primer contenido",
  excerpt: "Primer contenido",
  isFavorite: false,
  isDeleted: false,
  createdAt: "2026-07-23T20:00:00.000Z",
  updatedAt: "2026-07-23T20:00:00.000Z",
  deletedAt: null,
  contentHash: "hash",
  tags: [],
};

const editor = (current: Note = note) => (
  <NoteEditor
    note={current}
    mode="edit"
    infoOpen={false}
    onModeChange={vi.fn()}
    onToggleInfo={vi.fn()}
    onBack={vi.fn()}
  />
);
const title = () => screen.getByLabelText("Título de la nota");
const body = () => screen.getByLabelText("Contenido visual simulado");

describe("NoteEditor autosave", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.updateNote.mockReset();
    mocks.updateNote.mockImplementation(
      async (_id: string, input: { title: string; content: string }) => ({
        ...note,
        ...input,
        updatedAt: "2026-07-23T20:01:00.000Z",
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces rapid content changes into the latest version", async () => {
    render(editor());
    fireEvent.change(body(), { target: { value: "Versión intermedia" } });
    fireEvent.change(body(), { target: { value: "Versión más reciente" } });

    expect(mocks.updateNote).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(700));

    expect(mocks.updateNote).toHaveBeenCalledTimes(1);
    expect(mocks.updateNote).toHaveBeenCalledWith(note.id, {
      title: "Original",
      content: "Versión más reciente",
      expectedUpdatedAt: note.updatedAt,
    });
    expect(screen.getByText("Guardado")).toBeInTheDocument();
  });

  it("renames only when the title field is left, not on every key", async () => {
    render(editor());
    fireEvent.change(title(), { target: { value: "Títu" } });
    fireEvent.change(body(), { target: { value: "Otro contenido" } });
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(mocks.updateNote).toHaveBeenLastCalledWith(
      note.id,
      expect.objectContaining({ title: "Original" }),
    );

    fireEvent.change(title(), { target: { value: "Título nuevo" } });
    fireEvent.blur(title());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(mocks.updateNote).toHaveBeenLastCalledWith(
      note.id,
      expect.objectContaining({ title: "Título nuevo" }),
    );
    expect(mocks.updateNote).toHaveBeenCalledTimes(2);
  });

  it("saves pending work, title included, before leaving the note", async () => {
    render(editor());
    fireEvent.change(title(), { target: { value: "Antes de salir" } });
    let saved = false;
    await act(async () => {
      saved = await savePending();
    });
    expect(saved).toBe(true);
    expect(mocks.updateNote).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({ title: "Antes de salir" }),
    );
  });

  it("shows a change made elsewhere when nothing is pending", () => {
    const view = render(editor());
    view.rerender(
      editor({ ...note, content: "Desde fuera", contentHash: "otro" }),
    );
    expect(body()).toHaveValue("Desde fuera");
  });

  it("keeps the text on screen when saving fails", async () => {
    mocks.updateNote.mockRejectedValue(
      new DomainError("CONFLICT", "La nota cambió fuera de Diamnote."),
    );
    render(editor());
    fireEvent.change(body(), { target: { value: "Mi texto" } });
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(screen.getByRole("alert")).toHaveTextContent("La nota cambió");
    expect(body()).toHaveValue("Mi texto");
    await expect(savePending()).resolves.toBe(false);
  });
});
