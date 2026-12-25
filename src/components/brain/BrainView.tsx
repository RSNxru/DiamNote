import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import {
  Brain,
  FilePlus2,
  FileText,
  Folder,
  GraduationCap,
  Hash,
  Maximize2,
  Minus,
  Network,
  Plus,
  Search,
} from "lucide-react";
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
import { useSettingsStore } from "@/stores/settings-store";
import { useUiStore } from "@/stores/ui-store";

// El motor 3D es grande: se carga solo al abrir el mapa.
const BrainCanvas = lazy(async () => ({
  default: (await import("@/components/brain/BrainCanvas")).BrainCanvas,
}));

const typeLabel: Record<KnowledgeNodeType, { one: string; many: string }> = {
  note: { one: "Nota", many: "Notas" },
  course: { one: "Curso", many: "Cursos" },
  folder: { one: "Carpeta", many: "Carpetas" },
  tag: { one: "Etiqueta", many: "Etiquetas" },
  missing: { one: "Nota por crear", many: "Por crear" },
};
const nodeTypes = Object.keys(typeLabel) as KnowledgeNodeType[];

const everyType: Record<KnowledgeNodeType, boolean> = {
  note: true,
  folder: true,
  tag: true,
  course: true,
  missing: true,
};

const typeIcon: Record<
  KnowledgeNodeType,
  ComponentType<SVGProps<SVGSVGElement> & { size?: number }>
> = {
  note: FileText,
  course: GraduationCap,
  folder: Folder,
  tag: Hash,
  missing: FilePlus2,
};
const NodeIcon = ({ type }: { type: KnowledgeNodeType }) => {
  const Icon = typeIcon[type];
  return (
    <Icon size={14} className="node-icon" data-type={type} aria-hidden="true" />
  );
};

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
  const [visible, setVisible] = useState(everyType);
  const [positions, setPositions] = useState<GraphPosition[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [canDraw3d, setCanDraw3d] = useState(true);
  const canvasRef = useRef<GraphCanvasHandle>(null);
  const wanted = useSettingsStore((state) => state.settings.brainStyle);
  const updateSetting = useSettingsStore((state) => state.update);
  const is3d = canDraw3d && wanted === "3d";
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
  const savePositions = (next: GraphPosition[]) => {
    // Lo oculto por un filtro conserva su lugar; lo que ya no existe se olvida.
    const moved = new Set(next.map((place) => place.nodeId));
    const everything = new Set(
      buildGraph({ notes, folders, links, courses }, everyType).nodes.map(
        (node) => node.id,
      ),
    );
    const hidden = (positions ?? []).filter(
      ({ nodeId }) => !moved.has(nodeId) && everything.has(nodeId),
    );
    const places = [...hidden, ...next];
    setPositions(places);
    void graphRepository.savePositions(places).catch(() => undefined);
  };
  const isReady = graph.nodes.length > 0 && positions !== null;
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
      <div className={`brain-stage ${canDraw3d ? "dark" : ""}`}>
        {isReady && canDraw3d ? (
          <Suspense
            fallback={
              <div className="list-empty">
                <Brain size={34} strokeWidth={1.3} />
                <strong>Encendiendo tu cerebro…</strong>
              </div>
            }
          >
            <BrainCanvas
              key={wanted}
              ref={canvasRef}
              flat={is3d ? null : positions}
              graph={graph}
              selectedId={selected?.id ?? null}
              matches={matches}
              onSelect={setSelectedId}
              onOpen={(id) => {
                const node = nodeById.get(id);
                if (node) openNode(node);
              }}
              onSettled={savePositions}
              onFailure={() => setCanDraw3d(false)}
            />
          </Suspense>
        ) : isReady ? (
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
            onSettled={savePositions}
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
              <NodeIcon type={type} />
              {typeLabel[type].many}
            </button>
          ))}
        </div>
        <div className="brain-style" role="group" aria-label="Forma del mapa">
          {(
            [
              ["3d", "Cerebro 3D", Brain],
              ["flat", "Plano", Network],
            ] as const
          ).map(([style, label, Icon]) => (
            <button
              key={style}
              type="button"
              className="tag-chip"
              aria-pressed={(style === "3d") === is3d}
              disabled={style === "3d" && !canDraw3d}
              title={
                style === "3d" && !canDraw3d
                  ? "Este equipo no puede mostrar gráficos 3D"
                  : undefined
              }
              onClick={() => void updateSetting("brainStyle", style)}
            >
              <Icon size={14} aria-hidden="true" />
              {label}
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
              <NodeIcon type={selected.type} />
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
                <NodeIcon type={node.type} />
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
