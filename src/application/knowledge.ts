import type { Course } from "@/domain/entities/course";
import type { Folder } from "@/domain/entities/folder";
import type {
  KnowledgeEdge,
  KnowledgeGraph,
  KnowledgeNode,
  KnowledgeNodeType,
} from "@/domain/entities/knowledge-graph";
import type { Note, NoteLink, NoteListFilter } from "@/domain/entities/note";

/** Texto comparable: sin tildes ni mayúsculas. */
export const plain = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Misma regla que el motor nativo para reconocer un título dentro de `[[…]]`. */
export const titleKey = (value: string): string => value.trim().toLowerCase();

export const wikiLinkBase = (target: string): string =>
  target.split("#")[0]?.trim() ?? "";

export const findNoteByTitle = (
  notes: Note[],
  target: string,
): Note | undefined =>
  notes.find((note) => titleKey(note.title) === titleKey(target)) ??
  notes.find((note) => titleKey(note.title) === titleKey(wikiLinkBase(target)));

export const folderBranch = (
  folders: Folder[],
  folderId: string,
): Set<string> => {
  const branch = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (
        folder.parentId &&
        branch.has(folder.parentId) &&
        !branch.has(folder.id)
      ) {
        branch.add(folder.id);
        grew = true;
      }
    }
  }
  return branch;
};

export const folderPath = (
  folders: Folder[],
  folderId: string | null,
): string => {
  const names: string[] = [];
  let current = folders.find((folder) => folder.id === folderId);
  while (current) {
    names.unshift(current.name);
    const parentId: string | null = current.parentId;
    current = folders.find((folder) => folder.id === parentId);
  }
  return names.join(" / ");
};

export const filterNotes = (
  library: { notes: Note[]; trash: Note[]; folders: Folder[] },
  filter: NoteListFilter,
  query: string,
): Note[] => {
  let notes = filter.kind === "trash" ? library.trash : library.notes;
  if (filter.kind === "favorites")
    notes = notes.filter((note) => note.isFavorite);
  if (filter.kind === "recent") notes = notes.slice(0, 30);
  if (filter.kind === "folder") {
    const branch = folderBranch(library.folders, filter.folderId);
    notes = notes.filter((note) => note.folderId && branch.has(note.folderId));
  }
  if (filter.kind === "tag") {
    const tag = titleKey(filter.tag);
    notes = notes.filter((note) =>
      note.tags.some(
        (candidate) =>
          titleKey(candidate) === tag ||
          titleKey(candidate).startsWith(`${tag}/`),
      ),
    );
  }
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return notes;
  const matches = notes.flatMap((note) => {
    const title = plain(note.title);
    const text = `${title} ${plain(note.content)} ${plain(note.tags.join(" "))}`;
    if (!words.every((word) => text.includes(word))) return [];
    return [{ note, inTitle: words.every((word) => title.includes(word)) }];
  });
  return matches
    .sort((a, b) => Number(b.inTitle) - Number(a.inTitle))
    .map(({ note }) => note);
};

export const countTags = (notes: Note[]): { tag: string; count: number }[] => {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const tag of notes.flatMap((note) => note.tags)) {
    const entry = counts.get(titleKey(tag)) ?? { tag, count: 0 };
    entry.count += 1;
    counts.set(titleKey(tag), entry);
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag),
  );
};

/** Notas que mencionan el título sin haberlo enlazado todavía. */
export const unlinkedMentions = (
  notes: Note[],
  links: NoteLink[],
  note: Note,
): Note[] => {
  const title = plain(note.title).trim();
  if (title.length < 4 || title === "sin titulo") return [];
  const linked = new Set(
    links
      .filter((link) => link.targetId === note.id)
      .map((link) => link.sourceId),
  );
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
    "u",
  );
  return notes.filter(
    (candidate) =>
      candidate.id !== note.id &&
      !linked.has(candidate.id) &&
      pattern.test(plain(candidate.content)),
  );
};

const missingKey = (link: NoteLink): string =>
  titleKey(wikiLinkBase(link.target));

type GraphInput = {
  notes: Note[];
  folders: Folder[];
  links: NoteLink[];
  courses: Course[];
};

export const buildGraph = (
  { notes, folders, links, courses }: GraphInput,
  visible: Record<KnowledgeNodeType, boolean>,
): KnowledgeGraph => {
  const nodes = new Map<string, KnowledgeNode>();
  const edges = new Map<string, KnowledgeEdge>();
  const addNode = (
    type: KnowledgeNodeType,
    entityId: string,
    title: string,
  ) => {
    const id = `${type}:${entityId}`;
    if (visible[type] && !nodes.has(id))
      nodes.set(id, { id, entityId, type, title, degree: 0 });
  };
  const connect = (
    source: string,
    target: string,
    type: KnowledgeEdge["type"],
  ) => {
    if (source === target || !nodes.has(source) || !nodes.has(target)) return;
    const key = [source, target].sort().join("|");
    if (edges.has(key)) return;
    edges.set(key, { source, target, type });
    for (const id of [source, target]) {
      const node = nodes.get(id);
      if (node) node.degree += 1;
    }
  };

  // La carpeta de un curso y el curso son la misma idea: se muestra solo el curso.
  const folderNode = new Map(
    folders.map((folder) => [folder.id, `folder:${folder.id}`]),
  );
  if (visible.course)
    for (const course of courses)
      if (course.folderId && folderNode.has(course.folderId))
        folderNode.set(course.folderId, `course:${course.id}`);
  const inFolder = (id: string) => folderNode.get(id) ?? "";

  for (const note of notes) addNode("note", note.id, note.title);
  for (const folder of folders)
    if (inFolder(folder.id).startsWith("folder:"))
      addNode("folder", folder.id, folder.name);
  for (const course of courses) addNode("course", course.id, course.title);
  for (const { tag } of countTags(notes)) addNode("tag", titleKey(tag), tag);
  for (const link of links)
    if (!link.targetId)
      addNode("missing", missingKey(link), wikiLinkBase(link.target));

  for (const link of links)
    connect(
      `note:${link.sourceId}`,
      link.targetId ? `note:${link.targetId}` : `missing:${missingKey(link)}`,
      "links_to",
    );
  for (const course of courses) {
    for (const lesson of course.modules.flatMap((module) => module.lessons))
      if (lesson.noteId)
        connect(
          `course:${course.id}`,
          `note:${lesson.noteId}`,
          "course_material",
        );
  }
  for (const note of notes) {
    if (note.folderId)
      connect(inFolder(note.folderId), `note:${note.id}`, "contains");
    for (const tag of note.tags)
      connect(`tag:${titleKey(tag)}`, `note:${note.id}`, "tagged");
  }
  for (const folder of folders)
    if (folder.parentId)
      connect(inFolder(folder.parentId), inFolder(folder.id), "contains");

  return { nodes: [...nodes.values()], edges: [...edges.values()] };
};
