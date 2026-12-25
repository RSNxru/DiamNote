import { z } from "zod";

export const lessonSchema = z.object({
  id: z.string(),
  title: z.string(),
  done: z.boolean(),
  noteId: z.string().nullable(),
});

export const courseModuleSchema = z.object({
  id: z.string(),
  title: z.string(),
  lessons: z.array(lessonSchema),
});

export const courseSchema = z.object({
  id: z.string(),
  title: z.string(),
  provider: z.string(),
  url: z.string(),
  status: z.enum(["planned", "active", "paused", "done"]).catch("active"),
  folderId: z.string().nullable(),
  startDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  completedAt: z.string().nullable(),
  modules: z.array(courseModuleSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
  description: z.string(),
});

export type Lesson = z.infer<typeof lessonSchema>;
export type CourseModule = z.infer<typeof courseModuleSchema>;
export type Course = z.infer<typeof courseSchema>;
export type CourseStatus = Course["status"];

export const courseStatusLabel: Record<CourseStatus, string> = {
  planned: "Por empezar",
  active: "En curso",
  paused: "En pausa",
  done: "Terminado",
};

export const courseProgress = (
  course: Course,
): { done: number; total: number; percent: number } => {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const done = lessons.filter((lesson) => lesson.done).length;
  return {
    done,
    total: lessons.length,
    percent: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
  };
};
