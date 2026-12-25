import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  FilePlus2,
  FileText,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { folderBranch } from "@/application/knowledge";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { ProgressBar } from "@/components/courses/CoursesView";
import { AttachmentCard } from "@/components/files/AttachmentCard";
import {
  courseStatusLabel,
  type Course,
  type CourseModule,
  type CourseStatus,
  type Lesson,
} from "@/domain/entities/course";
import { vaultRepository } from "@/lib/repositories";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

/** Campo que se guarda al salir, no en cada tecla. */
function CommitInput({
  value,
  onCommit,
  multiline,
  ...props
}: {
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
  className?: string;
  placeholder?: string;
  type?: string;
  "aria-label": string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  const shared = {
    ...props,
    value: draft ?? value,
    onChange: (event: { target: { value: string } }) =>
      setDraft(event.target.value),
    onBlur: commit,
  };
  return multiline ? (
    <textarea rows={3} {...shared} />
  ) : (
    <input
      {...shared}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
    />
  );
}

const moveUp = <T,>(items: T[], index: number): T[] => {
  const next = [...items];
  const [item] = next.splice(index, 1);
  if (item) next.splice(index - 1, 0, item);
  return next;
};

export function CourseDetail({ course }: { course: Course }) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const attachments = useNotesStore((state) => state.attachments);
  const { updateCourse, deleteCourse, addAttachments, createNote, report } =
    useNotesStore.getState();
  const { openCourse, openNote, newNote, setAiOpen } = useUiStore.getState();
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lee el curso vigente: varios cambios seguidos se acumulan en vez de pisarse.
  const change = (patch: (current: Course) => Partial<Course>) => {
    const current = useNotesStore
      .getState()
      .courses.find((item) => item.id === course.id);
    if (current) void updateCourse({ ...current, ...patch(current) });
  };
  const changeModule = (
    moduleId: string,
    patch: (module: CourseModule) => CourseModule,
  ) =>
    change(({ modules }) => ({
      modules: modules.map((module) =>
        module.id === moduleId ? patch(module) : module,
      ),
    }));
  const changeLesson = (
    moduleId: string,
    lessonId: string,
    patch: Partial<Lesson>,
  ) =>
    changeModule(moduleId, (module) => ({
      ...module,
      lessons: module.lessons.map((lesson) =>
        lesson.id === lessonId ? { ...lesson, ...patch } : lesson,
      ),
    }));

  const courseNotes = useMemo(() => {
    if (!course.folderId) return [];
    const branch = folderBranch(folders, course.folderId);
    return notes.filter((note) => note.folderId && branch.has(note.folderId));
  }, [course.folderId, folders, notes]);
  const files = attachments.filter(
    (item) =>
      item.ownerId === course.id ||
      courseNotes.some((note) => note.id === item.ownerId),
  );
  const isWeb = /^https?:\/\//i.test(course.url);

  const linkNote = async (moduleId: string, lesson: Lesson, value: string) => {
    if (value !== "new")
      return changeLesson(moduleId, lesson.id, { noteId: value || null });
    const note = await createNote({
      title: lesson.title,
      folderId: course.folderId,
    });
    if (note) changeLesson(moduleId, lesson.id, { noteId: note.id });
  };

  return (
    <section className="page-view" aria-label={`Curso ${course.title}`}>
      <header className="page-header">
        <div className="min-w-0 flex-1">
          <button
            className="back-link"
            type="button"
            onClick={() => void openCourse(null)}
          >
            <ArrowLeft size={14} /> Todos los cursos
          </button>
          <CommitInput
            className="page-title-input"
            aria-label="Nombre del curso"
            value={course.title}
            onCommit={(title) => change(() => ({ title }))}
          />
          <ProgressBar course={course} />
        </div>
        <div className="page-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => setAiOpen(true)}
          >
            <Sparkles size={16} /> Estudiar con IA
          </button>
          <button
            className="icon-button danger-hover"
            type="button"
            onClick={() => setIsDeleting(true)}
            aria-label="Eliminar curso"
          >
            <Trash2 size={17} />
          </button>
        </div>
      </header>

      <div className="course-layout">
        <div className="course-main">
          <h2>Temario</h2>
          {course.modules.map((module, moduleIndex) => (
            <section className="course-module" key={module.id}>
              <header>
                <CommitInput
                  aria-label="Nombre del módulo"
                  value={module.title}
                  onCommit={(title) =>
                    changeModule(module.id, (item) => ({ ...item, title }))
                  }
                />
                <button
                  className="icon-button"
                  type="button"
                  disabled={moduleIndex === 0}
                  aria-label={`Subir ${module.title}`}
                  onClick={() =>
                    change(({ modules }) => ({
                      modules: moveUp(modules, moduleIndex),
                    }))
                  }
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  className="icon-button danger-hover"
                  type="button"
                  aria-label={`Quitar ${module.title}`}
                  onClick={() =>
                    change(({ modules }) => ({
                      modules: modules.filter((item) => item.id !== module.id),
                    }))
                  }
                >
                  <Trash2 size={15} />
                </button>
              </header>
              {module.lessons.map((lesson, lessonIndex) => {
                const note = notes.find((item) => item.id === lesson.noteId);
                return (
                  <div className="lesson-row" key={lesson.id}>
                    <input
                      type="checkbox"
                      checked={lesson.done}
                      aria-label={`${lesson.title} terminada`}
                      onChange={(event) =>
                        changeLesson(module.id, lesson.id, {
                          done: event.target.checked,
                        })
                      }
                    />
                    <CommitInput
                      className={lesson.done ? "is-done" : ""}
                      aria-label="Nombre de la lección"
                      value={lesson.title}
                      onCommit={(title) =>
                        changeLesson(module.id, lesson.id, { title })
                      }
                    />
                    {note ? (
                      <button
                        type="button"
                        className="lesson-note"
                        onClick={() => void openNote(note.id)}
                        title={`Abrir ${note.title}`}
                      >
                        <FileText size={14} />
                        <span className="truncate">{note.title}</span>
                      </button>
                    ) : (
                      <select
                        value=""
                        aria-label={`Apunte de ${lesson.title}`}
                        onChange={(event) =>
                          void linkNote(module.id, lesson, event.target.value)
                        }
                      >
                        <option value="">Agregar apunte…</option>
                        <option value="new">Crear una nota nueva</option>
                        <optgroup label="Usar una nota que ya existe">
                          {(courseNotes.length ? courseNotes : notes).map(
                            (item) => (
                              <option key={item.id} value={item.id}>
                                {item.title}
                              </option>
                            ),
                          )}
                        </optgroup>
                      </select>
                    )}
                    <button
                      className="icon-button"
                      type="button"
                      disabled={lessonIndex === 0}
                      aria-label={`Subir ${lesson.title}`}
                      onClick={() =>
                        changeModule(module.id, (item) => ({
                          ...item,
                          lessons: moveUp(item.lessons, lessonIndex),
                        }))
                      }
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="icon-button danger-hover"
                      type="button"
                      aria-label={`Quitar ${lesson.title}`}
                      onClick={() =>
                        changeModule(module.id, (item) => ({
                          ...item,
                          lessons: item.lessons.filter(
                            (candidate) => candidate.id !== lesson.id,
                          ),
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
              <form
                className="lesson-new"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const title = String(
                    new FormData(form).get("title") ?? "",
                  ).trim();
                  if (!title) return;
                  form.reset();
                  changeModule(module.id, (item) => ({
                    ...item,
                    lessons: [
                      ...item.lessons,
                      {
                        id: crypto.randomUUID(),
                        title,
                        done: false,
                        noteId: null,
                      },
                    ],
                  }));
                }}
              >
                <Plus size={15} />
                <input
                  name="title"
                  placeholder="Agregar lección y presionar Enter"
                  aria-label={`Nueva lección en ${module.title}`}
                  maxLength={200}
                />
              </form>
            </section>
          ))}
          <button
            className="secondary-button"
            type="button"
            onClick={() =>
              change(({ modules }) => ({
                modules: [
                  ...modules,
                  {
                    id: crypto.randomUUID(),
                    title: `Módulo ${modules.length + 1}`,
                    lessons: [],
                  },
                ],
              }))
            }
          >
            <Plus size={16} /> Agregar módulo
          </button>

          <div className="course-heading">
            <h2>Apuntes</h2>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void newNote({ folderId: course.folderId })}
            >
              <FilePlus2 size={16} /> Nuevo apunte
            </button>
          </div>
          {courseNotes.length ? (
            <ul className="link-list course-notes">
              {courseNotes.map((note) => (
                <li key={note.id}>
                  <button type="button" onClick={() => void openNote(note.id)}>
                    <FileText size={15} />
                    <span className="truncate">{note.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              Las notas de la carpeta del curso aparecen aquí.
            </p>
          )}

          <div className="course-heading">
            <h2>Archivos</h2>
            <button
              className="secondary-button"
              type="button"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} /> Subir
            </button>
            <input
              ref={fileInputRef}
              className="visually-hidden"
              type="file"
              multiple
              tabIndex={-1}
              aria-label="Subir archivos al curso"
              onChange={(event) => {
                void addAttachments({ kind: "course", id: course.id }, [
                  ...(event.target.files ?? []),
                ]);
                event.target.value = "";
              }}
            />
          </div>
          {files.length ? (
            <div className="file-grid compact">
              {files.map((file) => (
                <AttachmentCard key={file.id} attachment={file} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Sube guías, presentaciones, certificados o grabaciones.
            </p>
          )}
        </div>

        <aside className="course-side settings-form">
          <label>
            Estado
            <select
              value={course.status}
              onChange={(event) =>
                change(() => ({ status: event.target.value as CourseStatus }))
              }
            >
              {Object.entries(courseStatusLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            Plataforma o institución
            <CommitInput
              aria-label="Plataforma o institución"
              value={course.provider}
              placeholder="Ej. Coursera, universidad"
              onCommit={(provider) => change(() => ({ provider }))}
            />
          </label>
          <label className="form-field">
            Página del curso
            <CommitInput
              aria-label="Página del curso"
              type="url"
              value={course.url}
              placeholder="https://…"
              onCommit={(url) => change(() => ({ url: url.trim() }))}
            />
          </label>
          {isWeb && (
            <button
              className="secondary-button"
              type="button"
              onClick={() =>
                void vaultRepository.openExternal(course.url).catch(report)
              }
            >
              <ExternalLink size={15} /> Abrir página
            </button>
          )}
          <label className="form-field">
            Inicio
            <input
              type="date"
              value={course.startDate ?? ""}
              onChange={(event) =>
                change(() => ({ startDate: event.target.value || null }))
              }
            />
          </label>
          <label className="form-field">
            Fecha meta
            <input
              type="date"
              value={course.dueDate ?? ""}
              onChange={(event) =>
                change(() => ({ dueDate: event.target.value || null }))
              }
            />
          </label>
          <label className="form-field">
            Descripción
            <CommitInput
              multiline
              aria-label="Descripción del curso"
              value={course.description}
              placeholder="Qué quieres lograr con este curso"
              onCommit={(description) => change(() => ({ description }))}
            />
          </label>
        </aside>
      </div>

      {isDeleting && (
        <ConfirmModal
          title="Eliminar curso"
          confirmLabel="Eliminar curso"
          onClose={() => setIsDeleting(false)}
          onConfirm={async () => {
            if (await deleteCourse(course.id)) await openCourse(null);
          }}
        >
          El curso <strong className="text-ink">{course.title}</strong> irá a la
          carpeta de papelera de la bóveda. Tus apuntes y su carpeta se
          conservan.
        </ConfirmModal>
      )}
    </section>
  );
}
