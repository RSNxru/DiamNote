import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Eraser,
  FileText,
  GraduationCap,
  NotebookPen,
  Paperclip,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { AiKeyForm } from "@/components/ai/AiKeyForm";
import { MarkdownPreview } from "@/components/editor/MarkdownPreview";
import type { AiScope, AiSource } from "@/domain/entities/ai";
import { useAiStore, withoutCitations, type AiTurn } from "@/stores/ai-store";
import { plural } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";
import { useSettingsStore } from "@/stores/settings-store";
import { savePending, useUiStore } from "@/stores/ui-store";

const suggestions: Record<
  AiScope["kind"],
  { label: string; question: string }[]
> = {
  vault: [
    {
      label: "¿Qué he estado aprendiendo?",
      question:
        "Mira mis notas más recientes y cuéntame en qué temas he estado trabajando y qué debería repasar.",
    },
    {
      label: "Conectar ideas",
      question:
        "¿Qué notas mías se relacionan entre sí y todavía no están enlazadas? Propón enlaces y explica por qué.",
    },
  ],
  note: [
    {
      label: "Resumir",
      question: "Resume esta nota en sus ideas principales.",
    },
    {
      label: "Explicar simple",
      question:
        "Explícame esta nota con palabras simples y un ejemplo cotidiano.",
    },
    {
      label: "Preguntas de repaso",
      question:
        "Hazme 8 preguntas de repaso sobre esta nota, de menor a mayor dificultad, con las respuestas al final.",
    },
    {
      label: "¿Qué le falta?",
      question:
        "¿Qué conceptos importantes faltan o están poco claros en esta nota? Sugiere cómo completarla.",
    },
  ],
  course: [
    {
      label: "Resumir el curso",
      question: "Resume lo que llevo de este curso, módulo por módulo.",
    },
    {
      label: "Plan de estudio",
      question:
        "Arma un plan de estudio con las lecciones que me faltan, considerando la fecha meta si existe.",
    },
    {
      label: "Prueba de repaso",
      question:
        "Hazme una prueba de 10 preguntas sobre este curso basada en mis apuntes, con las respuestas al final.",
    },
  ],
};

function Turn({
  turn,
  onSource,
}: {
  turn: AiTurn;
  onSource: (source: AiSource) => void;
}) {
  const saveAsNote = () => {
    const notes = turn.sources
      .filter((source) => source.kind === "note")
      .map((source) => `- [[${source.title}]]`);
    void useUiStore.getState().newNote({
      title: turn.question.replace(/[\n|]+/g, " ").slice(0, 80),
      tags: ["ia"],
      content: `> ${turn.question.replaceAll("\n", "\n> ")}\n\n${withoutCitations(turn.answer)}${notes.length ? `\n\n## Fuentes\n\n${notes.join("\n")}` : ""}\n`,
    });
  };
  return (
    <article className="ai-turn">
      <p className="ai-question">{turn.question}</p>
      {turn.answer && (
        <MarkdownPreview
          content={turn.answer}
          onSource={(index) => {
            const source = turn.sources[index];
            if (source) onSource(source);
          }}
        />
      )}
      {turn.status === "thinking" && (
        <p className="ai-thinking" role="status">
          <span className="loading-diamond" />
          {turn.sources.length
            ? `Leyendo ${turn.sources.length} de tus documentos…`
            : "Pensando…"}
        </p>
      )}
      {turn.error && (
        <p className="error-banner" role="alert">
          {turn.error}
        </p>
      )}
      {turn.status === "cancelled" && (
        <p className="ai-hint">Respuesta detenida.</p>
      )}
      {turn.truncated && (
        <p className="ai-hint">La respuesta se cortó por ser muy larga.</p>
      )}
      {turn.sources.length > 0 && turn.status !== "thinking" && (
        <details className="ai-sources">
          <summary>
            {plural(
              turn.sources.length,
              "documento consultado",
              "documentos consultados",
            )}
          </summary>
          <ol>
            {turn.sources.map((source) => (
              <li key={source.id}>
                <button type="button" onClick={() => onSource(source)}>
                  {source.kind === "note" ? (
                    <FileText size={13} />
                  ) : source.kind === "course" ? (
                    <GraduationCap size={13} />
                  ) : (
                    <Paperclip size={13} />
                  )}
                  <span className="truncate">{source.title}</span>
                  {source.truncated && <small>parcial</small>}
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
      {turn.answer &&
        (turn.status === "done" || turn.status === "cancelled") && (
          <button className="ghost-button" type="button" onClick={saveAsNote}>
            <NotebookPen size={15} /> Guardar como nota
          </button>
        )}
    </article>
  );
}

export function AiPanel() {
  const hasKey = useAiStore((state) => state.hasKey);
  const turns = useAiStore((state) => state.turns);
  const { ask, cancel, clear, checkKey } = useAiStore.getState();
  const consent = useSettingsStore((state) => state.settings.aiConsent);
  const update = useSettingsStore((state) => state.update);
  const view = useUiStore((state) => state.view);
  const noteId = useUiStore((state) => state.selectedNoteId);
  const courseId = useUiStore((state) => state.selectedCourseId);
  const { setAiOpen, openNote, openCourse, setViewer } = useUiStore.getState();
  const note = useNotesStore((state) =>
    view === "notes"
      ? state.notes.find((item) => item.id === noteId)
      : undefined,
  );
  const course = useNotesStore((state) =>
    view === "courses"
      ? state.courses.find((item) => item.id === courseId)
      : undefined,
  );
  const [question, setQuestion] = useState("");
  const [wholeVault, setWholeVault] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastTurn = turns.at(-1);
  const isRunning =
    lastTurn?.status === "thinking" || lastTurn?.status === "writing";
  const focused: AiScope | null = note
    ? { kind: "note", id: note.id }
    : course
      ? { kind: "course", id: course.id }
      : null;
  const scope: AiScope = focused && !wholeVault ? focused : { kind: "vault" };

  useEffect(() => {
    void checkKey();
  }, [checkKey]);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [lastTurn?.id, lastTurn?.answer, lastTurn?.status]);

  const send = async (text: string) => {
    // La IA lee lo guardado: primero se asegura lo último que se escribió.
    if (!text.trim() || !(await savePending())) return;
    setQuestion("");
    await ask(text, scope);
  };
  const openSource = (source: AiSource) => {
    if (source.kind === "note") void openNote(source.id);
    else if (source.kind === "course") void openCourse(source.id);
    else {
      const attachment = useNotesStore
        .getState()
        .attachments.find((item) => item.id === source.id);
      if (attachment) setViewer(attachment);
    }
  };

  return (
    <aside className="ai-panel" aria-label="Preguntar a la IA">
      <header>
        <strong>
          <Sparkles size={16} /> Pregúntale a tus notas
        </strong>
        {turns.length > 0 && (
          <button
            className="icon-button"
            type="button"
            onClick={clear}
            aria-label="Empezar otra conversación"
            title="Empezar otra conversación"
          >
            <Eraser size={16} />
          </button>
        )}
        <button
          className="icon-button"
          type="button"
          onClick={() => setAiOpen(false)}
          aria-label="Cerrar IA"
        >
          <X size={17} />
        </button>
      </header>

      {hasKey === false ? (
        <div className="ai-setup">
          <AiKeyForm />
        </div>
      ) : hasKey && !consent ? (
        <div className="ai-setup">
          <h3>Antes de empezar</h3>
          <p>
            Tus notas viven en este equipo. Al preguntar, Diamnote envía a
            Anthropic tu pregunta, los títulos de tus notas y el texto de las
            que se relacionan. Nada se envía si no preguntas.
          </p>
          <p>
            Anthropic puede conservar esas consultas hasta 30 días. Las
            respuestas pueden tener errores: revisa las fuentes citadas.
          </p>
          <button
            className="primary-button"
            type="button"
            onClick={() => void update("aiConsent", true)}
          >
            Entendido, activar
          </button>
        </div>
      ) : (
        <>
          <div className="ai-turns" aria-live="polite">
            {!turns.length && (
              <p className="ai-hint">
                Pregunta con tus palabras. La respuesta se basa en tus apuntes y
                muestra de dónde salió cada idea.
              </p>
            )}
            {turns.map((turn) => (
              <Turn key={turn.id} turn={turn} onSource={openSource} />
            ))}
            <div ref={endRef} />
          </div>
          {!isRunning && (
            <div className="ai-suggestions">
              {suggestions[scope.kind].map((item) => (
                <button
                  key={item.label}
                  className="tag-chip"
                  type="button"
                  disabled={!hasKey}
                  onClick={() => void send(item.question)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <form
            className="ai-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send(question);
            }}
          >
            {focused && (
              <select
                value={wholeVault ? "vault" : "focused"}
                aria-label="Qué notas usar"
                onChange={(event) =>
                  setWholeVault(event.target.value === "vault")
                }
              >
                <option value="focused">
                  {note
                    ? `Esta nota: ${note.title}`
                    : `Este curso: ${course?.title ?? ""}`}
                </option>
                <option value="vault">Todas mis notas</option>
              </select>
            )}
            <textarea
              rows={2}
              value={question}
              maxLength={8000}
              aria-label="Pregunta"
              placeholder={
                focused && !wholeVault
                  ? "Pregunta sobre esto…"
                  : "Pregunta a todas tus notas…"
              }
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey) return;
                event.preventDefault();
                if (!isRunning) void send(question);
              }}
            />
            {isRunning ? (
              <button
                className="primary-button icon-only"
                type="button"
                onClick={cancel}
                aria-label="Detener respuesta"
              >
                <Square size={15} fill="currentColor" />
              </button>
            ) : (
              <button
                className="primary-button icon-only"
                type="submit"
                disabled={!question.trim() || !hasKey}
                aria-label="Preguntar"
              >
                <ArrowUp size={17} />
              </button>
            )}
          </form>
        </>
      )}
    </aside>
  );
}
