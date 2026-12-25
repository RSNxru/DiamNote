import { useState } from "react";
import { GraduationCap, Plus } from "lucide-react";
import { parseSyllabus } from "@/application/syllabus";
import { Modal } from "@/components/common/Modal";
import { CourseDetail } from "@/components/courses/CourseDetail";
import {
  courseProgress,
  courseStatusLabel,
  type Course,
} from "@/domain/entities/course";
import { formatDay } from "@/lib/format";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

const order = { active: 0, planned: 1, paused: 2, done: 3 };

export function ProgressBar({ course }: { course: Course }) {
  const { done, total, percent } = courseProgress(course);
  return (
    <div className="progress">
      <div
        role="progressbar"
        aria-label={`Avance de ${course.title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <small>
        {total
          ? `${done} de ${total} lecciones · ${percent}%`
          : "Sin lecciones"}
      </small>
    </div>
  );
}

function CreateCourse({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [syllabus, setSyllabus] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const submit = async () => {
    if (!title.trim()) return;
    setIsSaving(true);
    const { createCourse, updateCourse } = useNotesStore.getState();
    const course = await createCourse(title.trim());
    setIsSaving(false);
    if (!course) return;
    const modules = parseSyllabus(syllabus);
    if (modules.length) void updateCourse({ ...course, modules });
    onClose();
    void useUiStore.getState().openCourse(course.id);
  };
  return (
    <Modal
      title="Nuevo curso"
      onClose={onClose}
      footer={
        <>
          <button className="ghost-button" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={!title.trim() || isSaving}
            onClick={() => void submit()}
          >
            Crear curso
          </button>
        </>
      }
    >
      <div className="settings-form">
        <label className="form-field">
          Nombre del curso
          <input
            data-autofocus
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && void submit()}
            placeholder="Ej. Redes desde cero"
          />
        </label>
        <label className="form-field">
          Temario (opcional)
          <textarea
            rows={7}
            value={syllabus}
            onChange={(event) => setSyllabus(event.target.value)}
            placeholder={
              "Módulo 1: Fundamentos\n- Qué es una red\n- Modelo OSI\nMódulo 2: Práctica\n- Primer laboratorio"
            }
          />
          <small>
            Pega la lista de clases, una por línea, y Diamnote arma los módulos.
          </small>
        </label>
      </div>
    </Modal>
  );
}

export function CoursesView() {
  const courses = useNotesStore((state) => state.courses);
  const selectedId = useUiStore((state) => state.selectedCourseId);
  const { openCourse } = useUiStore.getState();
  const [isCreating, setIsCreating] = useState(false);
  const selected = courses.find((course) => course.id === selectedId);

  if (selected) return <CourseDetail key={selected.id} course={selected} />;
  return (
    <section className="page-view" aria-label="Cursos">
      <header className="page-header">
        <div>
          <p className="eyebrow">Aprendizaje</p>
          <h1>Cursos</h1>
          <p>
            Cada curso reúne su temario, tus apuntes y sus archivos, y muestra
            cuánto has avanzado.
          </p>
        </div>
        <button
          className="primary-button"
          type="button"
          onClick={() => setIsCreating(true)}
        >
          <Plus size={17} /> Nuevo curso
        </button>
      </header>
      {courses.length ? (
        <div className="course-grid">
          {[...courses]
            .sort((a, b) => order[a.status] - order[b.status])
            .map((course) => (
              <button
                key={course.id}
                type="button"
                className="course-card"
                onClick={() => void openCourse(course.id)}
              >
                <span className="course-status" data-status={course.status}>
                  {courseStatusLabel[course.status]}
                </span>
                <strong>{course.title}</strong>
                {course.provider && <span>{course.provider}</span>}
                <ProgressBar course={course} />
                {course.dueDate && course.status !== "done" && (
                  <small>Meta: {formatDay(course.dueDate)}</small>
                )}
              </button>
            ))}
        </div>
      ) : (
        <div className="list-empty">
          <GraduationCap size={34} strokeWidth={1.3} />
          <strong>Todavía no hay cursos</strong>
          <span>Crea uno para ordenar sus clases, apuntes y archivos.</span>
        </div>
      )}
      {isCreating && <CreateCourse onClose={() => setIsCreating(false)} />}
    </section>
  );
}
