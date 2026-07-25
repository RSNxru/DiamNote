import { forwardRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "@/domain/entities/note";
import { NoteEditor } from "@/components/editor/NoteEditor";

const mocks = vi.hoisted(() => ({
  updateNote: vi.fn(),
  toggleFavorite: vi.fn(),
  trashNote: vi.fn(),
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
};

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

  it("debounces rapid title and content changes into the latest version", async () => {
    render(
      <NoteEditor
        note={note}
        mode="edit"
        onModeChange={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Título de la nota"), {
      target: { value: "Título nuevo" },
    });
    fireEvent.change(screen.getByLabelText("Contenido visual simulado"), {
      target: { value: "Versión intermedia" },
    });
    fireEvent.change(screen.getByLabelText("Contenido visual simulado"), {
      target: { value: "Versión más reciente" },
    });

    expect(mocks.updateNote).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(700));

    expect(mocks.updateNote).toHaveBeenCalledTimes(1);
    expect(mocks.updateNote).toHaveBeenCalledWith(note.id, {
      title: "Título nuevo",
      content: "Versión más reciente",
      expectedUpdatedAt: note.updatedAt,
    });
    expect(screen.getByText("Guardado")).toBeInTheDocument();
  });
});
