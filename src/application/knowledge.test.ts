import { describe, expect, it } from "vitest";
import {
  buildGraph,
  countTags,
  filterNotes,
  findNoteByTitle,
  unlinkedMentions,
} from "@/application/knowledge";
import { createLayout, fitCamera } from "@/application/graph-layout";
import { parseSyllabus } from "@/application/syllabus";
import type { Course } from "@/domain/entities/course";
import type { Folder } from "@/domain/entities/folder";
import type { Note, NoteLink } from "@/domain/entities/note";
import { cleanExcerpt } from "@/lib/format";

const date = "2026-12-25T12:00:00.000Z";
const note = (id: string, title: string, patch: Partial<Note> = {}): Note => ({
  id,
  title,
  relativePath: `${id}.md`,
  folderId: null,
  content: "",
  excerpt: null,
  isFavorite: false,
  isDeleted: false,
  createdAt: date,
  updatedAt: date,
  deletedAt: null,
  contentHash: id,
  tags: [],
  ...patch,
});
const folder = (id: string, name: string, parentId: string | null): Folder => ({
  id,
  name,
  parentId,
  relativePath: name,
  createdAt: date,
  updatedAt: date,
});

const folders = [
  folder("f1", "Informática", null),
  folder("f2", "Redes", "f1"),
];
const notes = [
  note("n1", "Docker", { folderId: "f2", tags: ["dev/ops"] }),
  note("n2", "Contenedores", {
    content: "Uso Docker a diario, y Canción de cuna.",
    tags: ["Dev"],
  }),
  note("n3", "Dockerfile", { content: "Los dockers no cuentan" }),
];
const links: NoteLink[] = [
  { sourceId: "n1", target: "Contenedores", targetId: "n2" },
  { sourceId: "n1", target: "Kubernetes", targetId: null },
];
const course: Course = {
  id: "c1",
  title: "Curso Docker",
  description: "",
  provider: "",
  url: "",
  status: "active",
  startDate: null,
  dueDate: null,
  completedAt: null,
  folderId: "f1",
  modules: [
    {
      id: "m1",
      title: "Uno",
      lessons: [{ id: "l1", title: "Intro", done: true, noteId: "n2" }],
    },
  ],
  createdAt: date,
  updatedAt: date,
};
const everything = {
  note: true,
  folder: true,
  tag: true,
  course: true,
  missing: true,
};

describe("knowledge", () => {
  it("finds a linked note ignoring case and heading fragments", () => {
    expect(findNoteByTitle(notes, " docker#Uso ")?.id).toBe("n1");
    expect(findNoteByTitle(notes, "Nada")).toBeUndefined();
  });

  it("includes subfolders and nested tags when filtering", () => {
    const library = { notes, trash: [], folders };
    const ids = (filter: Parameters<typeof filterNotes>[1], query = "") =>
      filterNotes(library, filter, query).map(({ id }) => id);
    expect(ids({ kind: "folder", folderId: "f1" })).toEqual(["n1"]);
    expect(ids({ kind: "tag", tag: "dev" })).toEqual(["n1", "n2"]);
    expect(ids({ kind: "all" }, "cancion")).toEqual(["n2"]);
    expect(ids({ kind: "all" }, "docker")[0]).toBe("n1");
  });

  it("counts tags without separating upper and lower case", () => {
    expect(
      countTags([
        note("a", "A", { tags: ["Dev"] }),
        note("b", "B", { tags: ["dev"] }),
      ]),
    ).toEqual([{ tag: "Dev", count: 2 }]);
  });

  it("suggests whole-word mentions that are not linked yet", () => {
    const [docker] = notes;
    expect(unlinkedMentions(notes, links, docker!).map(({ id }) => id)).toEqual(
      ["n2"],
    );
  });

  it("joins notes, folders, tags, courses and notes still to be written", () => {
    const { nodes, edges } = buildGraph(
      { notes, folders, links, courses: [course] },
      everything,
    );
    const ids = nodes.map(({ id }) => id);
    expect(ids).toContain("missing:kubernetes");
    const has = (a: string, b: string) =>
      edges.some(
        ({ source, target }) =>
          (source === a && target === b) || (source === b && target === a),
      );
    expect(has("note:n1", "note:n2")).toBe(true);
    expect(has("course:c1", "note:n2")).toBe(true);
    expect(ids).not.toContain("folder:f1");
    expect(has("course:c1", "folder:f2")).toBe(true);
    expect(has("tag:dev/ops", "note:n1")).toBe(true);
    expect(
      edges.every(
        ({ source, target }) => ids.includes(source) && ids.includes(target),
      ),
    ).toBe(true);
  });

  it("hides a type together with its connections", () => {
    const { nodes, edges } = buildGraph(
      { notes, folders, links, courses: [] },
      { ...everything, tag: false, folder: false },
    );
    expect(nodes.some(({ type }) => type === "tag")).toBe(false);
    expect(edges).toHaveLength(2);
  });

  it("keeps known positions and frames every node", () => {
    const graph = buildGraph(
      { notes, folders, links, courses: [] },
      everything,
    );
    const known = new Map(
      graph.nodes.map((node, index) => [node.id, { x: index * 100, y: 0 }]),
    );
    const settled = createLayout(graph, known);
    expect(settled.simulation.alpha()).toBe(0);
    expect(settled.nodes[1]).toMatchObject({ x: 100, y: 0 });

    known.delete("note:n3");
    expect(createLayout(graph, known).simulation.alpha()).toBe(1);

    const camera = fitCamera(settled.nodes, 800, 600);
    const half = ((graph.nodes.length - 1) * 100) / 2;
    expect(camera.x).toBe(half);
    expect(half * camera.zoom).toBeLessThanOrEqual(400);
  });
});

describe("syllabus", () => {
  it("turns a pasted list into modules and lessons", () => {
    const modules = parseSyllabus(
      "Módulo 1: Bases\n- Qué es\n- [ ] Instalar\n\n## Práctica\n1. Laboratorio",
    );
    expect(
      modules.map(({ title, lessons }) => [
        title,
        lessons.map((lesson) => lesson.title),
      ]),
    ).toEqual([
      ["Módulo 1: Bases", ["Qué es", "Instalar"]],
      ["Práctica", ["1. Laboratorio"]],
    ]);
  });

  it("puts loose lessons in a first module", () => {
    expect(parseSyllabus("Clase uno")[0]).toMatchObject({
      title: "Contenido",
      lessons: [{ title: "Clase uno", done: false }],
    });
  });
});

describe("cleanExcerpt", () => {
  it("reads like text, not like Markdown", () => {
    expect(
      cleanExcerpt(
        "_Hoy_ mi_variable **Hola** \\[x\\] [guía](/assets/a.pdf) &amp; ==clave==",
      ),
    ).toBe("Hoy mi_variable Hola [x] guía & clave");
    expect(cleanExcerpt(":::callout=tip\n- Repasa cada día\n:::")).toBe(
      "Repasa cada día",
    );
  });
});
