import type { CourseModule } from "@/domain/entities/course";

const lesson = (title: string) => ({
  id: crypto.randomUUID(),
  title,
  done: false,
  noteId: null,
});

/**
 * Convierte un temario pegado en módulos y lecciones. Un módulo empieza con `#`,
 * con “Módulo/Unidad/Semana…” o termina en dos puntos; el resto son lecciones.
 */
export const parseSyllabus = (text: string): CourseModule[] => {
  const modules: CourseModule[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const isModule =
      /^#+\s/.test(line) ||
      /^(m[oó]dulo|unidad|secci[oó]n|semana|cap[ií]tulo|parte)\b/i.test(line) ||
      /:$/.test(line);
    const title = line
      .replace(/^#+\s+/, "")
      .replace(/^[-*•]\s+(\[[ x]\]\s+)?/i, "")
      .replace(/:$/, "")
      .trim();
    if (!title) continue;
    if (isModule || !modules.length)
      modules.push({
        id: crypto.randomUUID(),
        title: isModule ? title : "Contenido",
        lessons: isModule ? [] : [lesson(title)],
      });
    else modules.at(-1)?.lessons.push(lesson(title));
  }
  return modules;
};
