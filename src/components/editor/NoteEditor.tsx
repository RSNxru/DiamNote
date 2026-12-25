import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Columns2,
  Edit3,
  Eye,
  PanelRight,
  Save,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import type { EditorMode, Note, SaveStatus } from "@/domain/entities/note";
import { errorMessage } from "@/domain/errors/domain-error";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";
import {
  RichTextEditor,
  type RichTextEditorHandle,
} from "@/components/editor/RichTextEditor";
import { useNotesStore } from "@/stores/notes-store";
import { registerSaveHandler, useUiStore } from "@/stores/ui-store";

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
  infoOpen: boolean;
  onModeChange: (mode: EditorMode) => void;
  onToggleInfo: () => void;
  onBack: () => void;
};

/** Se monta una vez por nota (`key={note.id}`), así nunca mezcla dos borradores. */
export function NoteEditor({
  note,
  mode,
  infoOpen,
  onModeChange,
  onToggleInfo,
  onBack,
}: NoteEditorProps) {
  const updateNote = useNotesStore((state) => state.updateNote);
  const toggleFavorite = useNotesStore((state) => state.toggleFavorite);
  const trashNote = useNotesStore((state) => state.trashNote);
  const addAttachments = useNotesStore((state) => state.addAttachments);
  const aiOpen = useUiStore((state) => state.aiOpen);
  const setAiOpen = useUiStore((state) => state.setAiOpen);
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  // Cambia cuando el texto llega desde fuera del editor y hay que volver a cargarlo.
  const [editorVersion, setEditorVersion] = useState(0);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const draftRef = useRef<Draft>({ title: note.title, content: note.content });
  const titleInputRef = useRef(note.title);
  const baselineRef = useRef(note);
  const revisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const richEditorRef = useRef<RichTextEditorHandle | null>(null);

  useEffect(() => {
    const baseline = baselineRef.current;
    if (note === baseline || inFlightRef.current) return;
    const contentChanged = note.contentHash !== baseline.contentHash;
    const isPending = revisionRef.current !== savedRevisionRef.current;
    // Con cambios locales pendientes se conserva la versión base: guardar avisará del conflicto.
    if (contentChanged && isPending) return;
    baselineRef.current = note;
    if (contentChanged) {
      draftRef.current = { ...draftRef.current, content: note.content };
      setContent(note.content);
      setEditorVersion((version) => version + 1);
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
          if (updated.title !== captured.title) {
            titleInputRef.current = updated.title;
            setTitle(updated.title);
          }
          // Renombrar puede corregir enlaces dentro de esta misma nota.
          if (updated.content !== captured.content) {
            setContent(updated.content);
            setEditorVersion((version) => version + 1);
          }
          draftRef.current = {
            title: updated.title,
            content: updated.content,
          };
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

  const markChanged = useCallback(() => {
    revisionRef.current += 1;
    setStatus("editing");
    setSaveError(null);
  }, []);

  const changeContent = useCallback(
    (next: string) => {
      draftRef.current = { ...draftRef.current, content: next };
      setContent(next);
      markChanged();
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void save(), 700);
    },
    [markChanged, save],
  );

  /**
   * El título se confirma al salir del campo, no en cada tecla: cambiarlo
   * renombra el archivo y corrige los enlaces de las demás notas.
   */
  const commitTitle = useCallback((): Promise<boolean> => {
    const next = titleInputRef.current.trim() || "Sin título";
    if (next !== draftRef.current.title) {
      draftRef.current = { ...draftRef.current, title: next };
      titleInputRef.current = next;
      setTitle(next);
      markChanged();
    }
    return save();
  }, [markChanged, save]);

  useEffect(() => registerSaveHandler(commitTitle), [commitTitle]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void commitTitle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitTitle]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  return (
    <section
      className="editor-shell"
      aria-label={`Editor de ${note.title}`}
      onDragOver={(event) => {
        // Sin esto, soltar un archivo fuera del texto abriría el archivo en la ventana.
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (event.defaultPrevented || !event.dataTransfer.files.length) return;
        event.preventDefault();
        void richEditorRef.current?.addFiles([...event.dataTransfer.files]);
      }}
    >
      <header className="editor-header">
        <button
          className="icon-button mobile-only"
          type="button"
          onClick={onBack}
          aria-label="Volver a las notas"
        >
          <ArrowLeft size={18} />
        </button>
        <input
          className="title-input"
          value={title}
          maxLength={200}
          onChange={(event) => {
            titleInputRef.current = event.target.value;
            setTitle(event.target.value);
          }}
          onBlur={() => void commitTitle()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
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
            onClick={() => void commitTitle()}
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
            <Star size={18} fill={note.isFavorite ? "currentColor" : "none"} />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-pressed={aiOpen}
            onClick={() => setAiOpen(!aiOpen)}
            aria-label="Preguntar a la IA"
            title="Preguntar a la IA"
          >
            <Sparkles size={18} />
          </button>
          <button
            className="icon-button desktop-only"
            type="button"
            aria-pressed={infoOpen}
            onClick={onToggleInfo}
            aria-label="Panel de conexiones e información"
            title="Conexiones e información"
          >
            <PanelRight size={18} />
          </button>
          <button
            className="icon-button danger-hover"
            type="button"
            onClick={async () => {
              if ((await commitTitle()) && (await trashNote(note.id))) onBack();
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
          {saveError} Los cambios siguen visibles; vuelve a intentar guardarlos.
        </div>
      )}

      <div className={`editor-content mode-${mode}`}>
        {mode !== "preview" && (
          <RichTextEditor
            key={editorVersion}
            ref={richEditorRef}
            content={content}
            disabled={false}
            onChange={changeContent}
            onFiles={(files) =>
              addAttachments({ kind: "note", id: note.id }, files)
            }
          />
        )}
        {mode !== "edit" && <MarkdownPreview content={content} />}
      </div>
    </section>
  );
}
