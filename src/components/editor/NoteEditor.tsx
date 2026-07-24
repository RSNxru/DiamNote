import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import { Columns2, Edit3, Eye, Save, Star, Trash2 } from "lucide-react";
import type { EditorMode, Note, SaveStatus } from "@/domain/entities/note";
import { errorMessage } from "@/domain/errors/domain-error";
import { useNotesStore } from "@/stores/notes-store";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";

export type NoteEditorHandle = {
  flush: () => Promise<boolean>;
  hasPendingChanges: () => boolean;
};

type Draft = { title: string; content: string };

const statusLabel: Record<SaveStatus, string> = {
  idle: "Sin cambios",
  editing: "Editando",
  saving: "Guardando…",
  saved: "Guardado",
  error: "Error al guardar",
};

type NoteEditorProps = {
  note: Note;
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onBack: () => void;
};

export const NoteEditor = forwardRef<NoteEditorHandle, NoteEditorProps>(
  function NoteEditor({ note, mode, onModeChange, onBack }, ref) {
    const updateNote = useNotesStore((state) => state.updateNote);
    const toggleFavorite = useNotesStore((state) => state.toggleFavorite);
    const trashNote = useNotesStore((state) => state.trashNote);
    const [draft, setDraft] = useState<Draft>({
      title: note.title,
      content: note.content,
    });
    const [status, setStatus] = useState<SaveStatus>("idle");
    const [saveError, setSaveError] = useState<string | null>(null);
    const draftRef = useRef(draft);
    const baselineRef = useRef(note);
    const revisionRef = useRef(0);
    const savedRevisionRef = useRef(0);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inFlightRef = useRef<Promise<boolean> | null>(null);

    useEffect(() => {
      if (baselineRef.current.id !== note.id) {
        baselineRef.current = note;
        const next = { title: note.title, content: note.content };
        draftRef.current = next;
        setDraft(next);
        revisionRef.current = 0;
        savedRevisionRef.current = 0;
        setStatus("idle");
        setSaveError(null);
      }
    }, [note]);

    const save = useCallback(async (): Promise<boolean> => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (inFlightRef.current) await inFlightRef.current;
      if (revisionRef.current === savedRevisionRef.current) return true;

      const revision = revisionRef.current;
      const captured = draftRef.current;
      const baseline = baselineRef.current;
      setStatus("saving");
      const operation = updateNote(baseline.id, {
        ...captured,
        expectedUpdatedAt: baseline.updatedAt,
      })
        .then((updated) => {
          baselineRef.current = updated;
          savedRevisionRef.current = revision;
          setSaveError(null);
          if (revisionRef.current === revision) {
            const confirmedDraft = {
              title: updated.title,
              content: updated.content,
            };
            draftRef.current = confirmedDraft;
            setDraft(confirmedDraft);
            setStatus("saved");
          } else {
            setStatus("editing");
          }
          return true;
        })
        .catch((error: unknown) => {
          setSaveError(errorMessage(error));
          setStatus("error");
          return false;
        })
        .finally(() => {
          inFlightRef.current = null;
        });
      inFlightRef.current = operation;
      const result = await operation;
      if (result && revisionRef.current !== revision) return save();
      return result;
    }, [updateNote]);

    const updateDraft = useCallback(
      (patch: Partial<Draft>) => {
        const next = { ...draftRef.current, ...patch };
        draftRef.current = next;
        revisionRef.current += 1;
        setDraft(next);
        setStatus("editing");
        setSaveError(null);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => void save(), 700);
      },
      [save],
    );

    useImperativeHandle(
      ref,
      () => ({
        flush: save,
        hasPendingChanges: () =>
          revisionRef.current !== savedRevisionRef.current,
      }),
      [save],
    );

    useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "s"
        ) {
          event.preventDefault();
          void save();
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [save]);

    useEffect(
      () => () => {
        if (timerRef.current) clearTimeout(timerRef.current);
      },
      [],
    );

    useEffect(() => {
      const warnBeforeClose = (event: BeforeUnloadEvent) => {
        if (revisionRef.current !== savedRevisionRef.current)
          event.preventDefault();
      };
      window.addEventListener("beforeunload", warnBeforeClose);
      return () => window.removeEventListener("beforeunload", warnBeforeClose);
    }, []);

    return (
      <section className="editor-shell" aria-label={`Editor de ${note.title}`}>
        <header className="editor-header">
          <button
            className="icon-button mobile-only"
            type="button"
            onClick={onBack}
            aria-label="Volver a las notas"
          >
            ←
          </button>
          <input
            className="title-input"
            value={draft.title}
            maxLength={200}
            onChange={(event) => updateDraft({ title: event.target.value })}
            aria-label="Título de la nota"
            placeholder="Sin título"
          />
          <div className="editor-actions">
            <span className={`save-status save-${status}`} role="status">
              {statusLabel[status]}
            </span>
            <button
              className="icon-button"
              type="button"
              onClick={() => void save()}
              aria-label="Guardar ahora"
              title="Guardar (Ctrl+S)"
            >
              <Save size={18} />
            </button>
            <button
              className="icon-button"
              type="button"
              onClick={() => void toggleFavorite(note)}
              aria-label={
                note.isFavorite ? "Quitar de favoritos" : "Añadir a favoritos"
              }
            >
              <Star
                size={18}
                fill={note.isFavorite ? "currentColor" : "none"}
              />
            </button>
            <button
              className="icon-button danger-hover"
              type="button"
              onClick={async () => {
                if (await save()) await trashNote(note.id);
              }}
              aria-label="Mover a papelera"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </header>

        <nav className="mode-tabs" aria-label="Modo del editor">
          <button
            className={mode === "edit" ? "active" : ""}
            type="button"
            onClick={() => onModeChange("edit")}
          >
            <Edit3 size={15} /> Editar
          </button>
          <button
            className={mode === "preview" ? "active" : ""}
            type="button"
            onClick={() => onModeChange("preview")}
          >
            <Eye size={15} /> Vista previa
          </button>
          <button
            className={`desktop-only ${mode === "split" ? "active" : ""}`}
            type="button"
            onClick={() => onModeChange("split")}
          >
            <Columns2 size={15} /> Dividido
          </button>
        </nav>

        {saveError && (
          <div className="error-banner" role="alert">
            {saveError} Los cambios siguen visibles; vuelve a intentar
            guardarlos.
          </div>
        )}

        <div className={`editor-content mode-${mode}`}>
          {mode !== "preview" && (
            <div className="code-editor" aria-label="Contenido Markdown">
              <CodeMirror
                value={draft.content}
                height="100%"
                extensions={[markdown(), EditorView.lineWrapping]}
                onChange={(content) => updateDraft({ content })}
                basicSetup={{
                  searchKeymap: true,
                  history: true,
                  foldGutter: false,
                  highlightActiveLineGutter: false,
                }}
                placeholder="Empieza a escribir en Markdown…"
              />
            </div>
          )}
          {mode !== "edit" && <MarkdownPreview content={draft.content} />}
        </div>
      </section>
    );
  },
);
