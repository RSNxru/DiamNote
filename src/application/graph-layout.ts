import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type {
  GraphPosition,
  KnowledgeEdge,
  KnowledgeGraph,
  KnowledgeNode,
} from "@/domain/entities/knowledge-graph";

export type LayoutNode = KnowledgeNode &
  SimulationNodeDatum & { x: number; y: number };
export type LayoutLink = SimulationLinkDatum<LayoutNode> & {
  type: KnowledgeEdge["type"];
  source: LayoutNode;
  target: LayoutNode;
};
export type GraphLayout = {
  nodes: LayoutNode[];
  links: LayoutLink[];
  simulation: Simulation<LayoutNode, LayoutLink>;
};

export type Camera = { x: number; y: number; zoom: number };

export const nodeRadius = (node: KnowledgeNode): number =>
  (node.type === "course" || node.type === "folder" ? 8 : 5) +
  Math.min(11, Math.sqrt(node.degree) * 2.4);

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

/** Conserva el lugar de lo ya conocido y pone lo nuevo cerca de un vecino. */
export const createLayout = (
  graph: KnowledgeGraph,
  known: ReadonlyMap<string, Pick<GraphPosition, "x" | "y">>,
): GraphLayout => {
  const neighbour = (id: string) => {
    for (const edge of graph.edges) {
      const other =
        edge.source === id
          ? edge.target
          : edge.target === id
            ? edge.source
            : "";
      const position = known.get(other);
      if (position) return position;
    }
    return { x: 0, y: 0 };
  };
  const nodes: LayoutNode[] = graph.nodes.map((node, index) => {
    const position = known.get(node.id);
    if (position) return { ...node, x: position.x, y: position.y };
    const near = neighbour(node.id);
    const distance = 24 * Math.sqrt(index + 1);
    return {
      ...node,
      x: near.x + Math.cos(index * goldenAngle) * distance,
      y: near.y + Math.sin(index * goldenAngle) * distance,
    };
  });
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const links = graph.edges.flatMap(
    ({ source, target, type }): LayoutLink[] => {
      const from = byId.get(source);
      const to = byId.get(target);
      return from && to ? [{ source: from, target: to, type }] : [];
    },
  );
  const isSettled = nodes.every((node) => known.has(node.id));
  const simulation = forceSimulation<LayoutNode, LayoutLink>(nodes)
    .force(
      "link",
      forceLink<LayoutNode, LayoutLink>(links)
        .distance((link) => (link.type === "links_to" ? 80 : 62))
        .strength((link) => (link.type === "links_to" ? 0.42 : 0.24)),
    )
    .force(
      "charge",
      forceManyBody<LayoutNode>().strength(-190).distanceMax(520),
    )
    .force("x", forceX<LayoutNode>().strength(0.045))
    .force("y", forceY<LayoutNode>().strength(0.06))
    .force(
      "collide",
      forceCollide<LayoutNode>((node) => nodeRadius(node) + 9),
    )
    .stop();
  // Un mapa que ya estaba ordenado no se vuelve a desarmar.
  simulation.alpha(isSettled ? 0 : 1);
  return { nodes, links, simulation };
};

/** El mapa ya ordenado, sin mostrar el movimiento. */
export const settleLayout = (
  graph: KnowledgeGraph,
  known: ReadonlyMap<string, Pick<GraphPosition, "x" | "y">>,
): GraphPosition[] => {
  const { nodes, simulation } = createLayout(graph, known);
  while (simulation.alpha() > simulation.alphaMin()) simulation.tick();
  return nodes.map(({ id, x, y }) => ({ nodeId: id, x, y }));
};

/** Encuadre que muestra todos los puntos con un margen. */
export const fitCamera = (
  nodes: readonly { x: number; y: number }[],
  width: number,
  height: number,
): Camera => {
  if (!nodes.length) return { x: 0, y: 0, zoom: 1 };
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    zoom: Math.max(
      0.15,
      Math.min(
        1.5,
        (width - 140) / Math.max(1, right - left),
        (height - 120) / Math.max(1, bottom - top),
      ),
    ),
  };
};
