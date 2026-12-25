import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Network, Plus, Search } from "lucide-react";
import { buildGraph, plain } from "@/application/knowledge";
import {
  GraphCanvas,
  type GraphCanvasHandle,
} from "@/components/brain/GraphCanvas";
import type {
  GraphPosition,
  KnowledgeNode,
  KnowledgeNodeType,
} from "@/domain/entities/knowledge-graph";
import { plural } from "@/lib/format";
import { graphRepository } from "@/lib/repositories";
import { useNotesStore } from "@/stores/notes-store";
import { useUiStore } from "@/stores/ui-store";

const typeLabel: Record<KnowledgeNodeType, { one: string; many: string }> = {
  note: { one: "Nota", many: "Notas" },
  course: { one: "Curso", many: "Cursos" },
  folder: { one: "Carpeta", many: "Carpetas" },
  tag: { one: "Etiqueta", many: "Etiquetas" },
  missing: { one: "Nota por crear", many: "Por crear" },
};
const nodeTypes = Object.keys(typeLabel) as KnowledgeNodeType[];

const openLabel: Record<KnowledgeNodeType, string> = {
  note: "Abrir nota",
  course: "Abrir curso",
  folder: "Ver sus notas",
  tag: "Ver sus notas",
  missing: "Crear nota",
};

const openNode = (node: KnowledgeNode) => {
  const { openNote, openCourse, openTarget, setFilter } = useUiStore.getState();
  switch (node.type) {
    case "note":
      return void openNote(node.entityId);
    case "course":
      return void openCourse(node.entityId);
    case "folder":
      return void setFilter({ kind: "folder", folderId: node.entityId });
    case "tag":
      return void setFilter({ kind: "tag", tag: node.title });
    case "missing":
      return void openTarget(node.title);
  }
};

export function BrainView() {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const links = useNotesStore((state) => state.links);
  const courses = useNotesStore((state) => state.courses);
  const [visible, setVisible] = useState<Record<KnowledgeNodeType, boolean>>({
    note: true,
    folder: true,
    tag: true,
    course: true,
    missing: true,
  });
  const [positions, setPositions] = useState<GraphPosition[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const canvasRef = useRef<GraphCanvasHandle>(null);

  useEffect(() => {
    let active = true;
    void graphRepository
      .positions()
      .catch(() => [])
      .then((saved) => active && setPositions(saved));
    return () => {
      active = false;
    };
  }, []);

  const graph = useMemo(
    () => buildGraph({ notes, folders, links, courses }, visible),
    [courses, folders, links, notes, visible],
  );
  const nodeById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );
  const words = plain(query).split(/\s+/).filter(Boolean);
  const matches = words.length
    ? new Set(
        graph.nodes
          .filter((node) =>
            words.every((word) => plain(node.title).includes(word)),
          )
          .map((node) => node.id),
      )
    : null;
  const selected = selectedId ? nodeById.get(selectedId) : undefined;
  const neighbours = selected
    ? graph.edges
        .flatMap((edge) =>
          edge.source === selected.id
            ? [edge.target]
            : edge.target === selected.id
              ? [edge.source]
              : [],
        )
        .flatMap((id) => nodeById.get(id) ?? [])
    : [];
  const listed = selected
    ? neighbours
    : [...graph.nodes]
        .filter((node) => !matches || matches.has(node.id))
        .sort((a, b) => b.degree - a.degree)
        .slice(0, 40);
  const loose = graph.nodes.filter(
    (node) => node.type === "note" && node.degree === 0,
  ).length;

  return (
    <section className="brain-view" aria-label="Mi cerebro">
      <div className="brain-stage">
        {graph.nodes.length > 0 && positions ? (
          <GraphCanvas
            ref={canvasRef}
            graph={graph}
            initialPositions={positions}
            selectedId={selected?.id ?? null}
            matches={matches}
            onSelect={setSelectedId}
            onOpen={(id) => {
              const node = nodeById.get(id);
              if (node) openNode(node);
            }}
            onSettled={(next) =>
              void graphRepository.savePositions(next).catch(() => undefined)
            }
          />
        ) : (
          <div className="list-empty">
            <Network size={34} strokeWidth={1.3} />
            <strong>
              {positions ? "Tu cerebro está vacío" : "Ordenando tus ideas…"}
            </strong>
            {positions && (
              <span>
                Crea notas y conéctalas escribiendo [[ y el nombre de otra nota.
              </span>
            )}
          </div>
        )}
        <div className="brain-filters" role="group" aria-label="Qué mostrar">
          {nodeTypes.map((type) => (
            <button
              key={type}
              type="button"
              className={`tag-chip ${visible[type] ? "active" : ""}`}
              aria-pressed={visible[type]}
              onClick={() =>
                setVisible((current) => ({
                  ...current,
                  [type]: !current[type],
                }))
              }
            >
              <span className="node-dot" data-type={type} />
              {typeLabel[type].many}
            </button>
          ))}
        </div>
        <div className="brain-zoom" role="group" aria-label="Acercamiento">
          <button
            type="button"
            className="icon-button"
            onClick={() => canvasRef.current?.zoomBy(1.3)}
            aria-label="Acercar"
          >
            <Plus size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => canvasRef.current?.zoomBy(1 / 1.3)}
            aria-label="Alejar"
          >
            <Minus size={17} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => canvasRef.current?.fit()}
            aria-label="Ver todo el mapa"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
      <aside className="brain-panel">
        <p className="eyebrow">Mapa de ideas</p>
        <h1>Mi cerebro</h1>
        <p>
          {plural(graph.nodes.length, "elemento", "elementos")} ·{" "}
          {plural(graph.edges.length, "conexión", "conexiones")}
          {loose > 0 && ` · ${plural(loose, "nota suelta", "notas sueltas")}`}
        </p>
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Buscar en el mapa</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedId(null);
            }}
            placeholder="Buscar en el mapa"
          />
        </label>
        {selected && (
          <div className="brain-selected">
            <small>
              <span className="node-dot" data-type={selected.type} />
              {typeLabel[selected.type].one}
            </small>
            <strong>{selected.title}</strong>
            <button
              className="primary-button"
              type="button"
              onClick={() => openNode(selected)}
            >
              {openLabel[selected.type]}
            </button>
          </div>
        )}
        <h2>
          {selected
            ? `Conectado con (${neighbours.length})`
            : matches
              ? "Resultados"
              : "Lo más conectado"}
        </h2>
        <ul className="link-list">
          {listed.map((node) => (
            <li key={node.id}>
              <button
                type="button"
                onClick={() => setSelectedId(node.id)}
                onDoubleClick={() => openNode(node)}
              >
                <span className="node-dot" data-type={node.type} />
                <span className="truncate">{node.title}</span>
                <small>{node.degree}</small>
              </button>
            </li>
          ))}
        </ul>
        {!listed.length && <p>Nada por aquí todavía.</p>}
      </aside>
    </section>
  );
}
