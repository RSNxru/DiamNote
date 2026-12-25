import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  createLayout,
  fitCamera,
  nodeRadius,
  type Camera,
  type GraphLayout,
  type LayoutNode,
} from "@/application/graph-layout";
import type {
  GraphPosition,
  KnowledgeGraph,
  KnowledgeNodeType,
} from "@/domain/entities/knowledge-graph";

export type GraphCanvasHandle = {
  fit: () => void;
  zoomBy: (factor: number) => void;
};

type GraphCanvasProps = {
  graph: KnowledgeGraph;
  initialPositions: GraphPosition[];
  selectedId: string | null;
  /** Lo que coincide con la búsqueda; `null` cuando no se busca. */
  matches: ReadonlySet<string> | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onSettled: (positions: GraphPosition[]) => void;
};

const types: KnowledgeNodeType[] = [
  "note",
  "folder",
  "tag",
  "course",
  "missing",
];
const clampZoom = (zoom: number) => Math.min(4, Math.max(0.1, zoom));

type Drag = {
  node: LayoutNode | null;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
};

export const GraphCanvas = forwardRef<GraphCanvasHandle, GraphCanvasProps>(
  function GraphCanvas(props, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const propsRef = useRef(props);
    propsRef.current = props;
    const layoutRef = useRef<GraphLayout | null>(null);
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
    const positionsRef = useRef(
      new Map(props.initialPositions.map((item) => [item.nodeId, item])),
    );
    const hoverRef = useRef<string | null>(null);
    const dragRef = useRef<Drag | null>(null);
    const frameRef = useRef(0);
    // Mientras nadie mueva la cámara, el mapa se mantiene encuadrado solo.
    const autoFitRef = useRef(true);
    const drawRef = useRef<() => void>(() => undefined);

    const schedule = () => {
      if (!frameRef.current)
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = 0;
          drawRef.current();
        });
    };

    drawRef.current = () => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      const layout = layoutRef.current;
      if (!canvas || !context || !layout) return;
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      if (
        canvas.width !== Math.round(width * ratio) ||
        canvas.height !== Math.round(height * ratio)
      ) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      const { simulation, nodes, links } = layout;
      const isMoving = simulation.alpha() > simulation.alphaMin();
      if (isMoving) simulation.tick();
      if (autoFitRef.current)
        cameraRef.current = fitCamera(nodes, width, height);

      const { selectedId, matches } = propsRef.current;
      const camera = cameraRef.current;
      const style = getComputedStyle(canvas);
      const color = (name: string) => style.getPropertyValue(name).trim();
      const palette = Object.fromEntries(
        types.map((type) => [type, color(`--node-${type}`)]),
      ) as Record<KnowledgeNodeType, string>;
      const ink = color("--ink");
      const line = color("--graph-line");
      const halo = color("--workspace");
      const focus = hoverRef.current ?? selectedId;
      const near = new Set<string>();
      if (focus)
        for (const { source, target } of links)
          if (source.id === focus) near.add(target.id);
          else if (target.id === focus) near.add(source.id);
      const isDim = (id: string) =>
        matches
          ? !matches.has(id)
          : focus
            ? id !== focus && !near.has(id)
            : false;

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.translate(width / 2, height / 2);
      context.scale(camera.zoom, camera.zoom);
      context.translate(-camera.x, -camera.y);

      for (const { source, target, type } of links) {
        const active = focus === source.id || focus === target.id;
        context.globalAlpha = active
          ? 0.95
          : isDim(source.id) || isDim(target.id)
            ? 0.12
            : type === "links_to"
              ? 0.75
              : 0.4;
        context.strokeStyle = active ? palette.note : line;
        context.lineWidth =
          (type === "links_to" ? 1.6 : 1) / Math.sqrt(camera.zoom);
        context.beginPath();
        context.moveTo(source.x, source.y);
        context.lineTo(target.x, target.y);
        context.stroke();
      }

      for (const node of nodes) {
        const radius = nodeRadius(node);
        context.globalAlpha = isDim(node.id) ? 0.22 : 1;
        context.beginPath();
        context.arc(node.x, node.y, radius, 0, Math.PI * 2);
        if (node.type === "missing") {
          context.setLineDash([3, 3]);
          context.lineWidth = 1.6;
          context.strokeStyle = palette.missing;
          context.stroke();
          context.setLineDash([]);
        } else {
          context.fillStyle = palette[node.type];
          context.fill();
        }
        if (node.id === selectedId) {
          context.lineWidth = 2.5;
          context.strokeStyle = ink;
          context.beginPath();
          context.arc(node.x, node.y, radius + 4, 0, Math.PI * 2);
          context.stroke();
        }
      }

      const size = 12 / camera.zoom;
      context.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "top";
      context.lineJoin = "round";
      for (const node of nodes) {
        const dim = isDim(node.id);
        const isImportant =
          node.id === focus ||
          near.has(node.id) ||
          (matches?.has(node.id) ?? false);
        // De lejos solo se nombra lo más conectado, para que se pueda leer.
        if (!isImportant && (dim || camera.zoom * (6 + node.degree * 1.5) < 6))
          continue;
        const title =
          node.title.length > 32 ? `${node.title.slice(0, 31)}…` : node.title;
        const label = node.type === "tag" ? `#${title}` : title;
        const y = node.y + nodeRadius(node) + 4 / camera.zoom;
        context.globalAlpha = dim ? 0.4 : 1;
        context.lineWidth = 3.5 / camera.zoom;
        context.strokeStyle = halo;
        context.strokeText(label, node.x, y);
        context.fillStyle = ink;
        context.fillText(label, node.x, y);
      }
      context.globalAlpha = 1;

      if (!isMoving) return;
      if (simulation.alpha() > simulation.alphaMin()) schedule();
      else savePositions();
    };

    const savePositions = () => {
      const nodes = layoutRef.current?.nodes ?? [];
      for (const { id, x, y } of nodes)
        positionsRef.current.set(id, { nodeId: id, x, y });
      propsRef.current.onSettled(
        nodes.map(({ id, x, y }) => ({ nodeId: id, x, y })),
      );
    };

    const savePositionsRef = useRef(savePositions);
    savePositionsRef.current = savePositions;

    useEffect(() => {
      const positions = positionsRef.current;
      const layout = createLayout(props.graph, positions);
      const wasEmpty = !layoutRef.current;
      layoutRef.current = layout;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      // Los primeros pasos no se ven: así el mapa no “explota” al abrirse.
      const steps = reduced?.matches ? 400 : wasEmpty ? 80 : 0;
      for (
        let step = 0;
        step < steps &&
        layout.simulation.alpha() > layout.simulation.alphaMin();
        step += 1
      )
        layout.simulation.tick();
      schedule();
      return () => {
        for (const { id, x, y } of layout.nodes)
          positions.set(id, { nodeId: id, x, y });
      };
    }, [props.graph]);

    useEffect(schedule);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        autoFitRef.current = false;
        const camera = cameraRef.current;
        const zoom = clampZoom(camera.zoom * Math.exp(-event.deltaY * 0.0014));
        // El punto bajo el cursor se queda quieto.
        const dx = event.offsetX - canvas.clientWidth / 2;
        const dy = event.offsetY - canvas.clientHeight / 2;
        cameraRef.current = {
          x: camera.x + dx / camera.zoom - dx / zoom,
          y: camera.y + dy / camera.zoom - dy / zoom,
          zoom,
        };
        schedule();
      };
      canvas.addEventListener("wheel", onWheel, { passive: false });
      const resize = new ResizeObserver(schedule);
      resize.observe(canvas);
      const theme = new MutationObserver(schedule);
      theme.observe(document.documentElement, { attributeFilter: ["class"] });
      return () => {
        canvas.removeEventListener("wheel", onWheel);
        resize.disconnect();
        theme.disconnect();
        cancelAnimationFrame(frameRef.current);
        frameRef.current = 0;
        savePositionsRef.current();
      };
    }, []);

    useImperativeHandle(ref, () => ({
      fit: () => {
        autoFitRef.current = true;
        schedule();
      },
      zoomBy: (factor) => {
        autoFitRef.current = false;
        cameraRef.current = {
          ...cameraRef.current,
          zoom: clampZoom(cameraRef.current.zoom * factor),
        };
        schedule();
      },
    }));

    const toWorld = (event: ReactPointerEvent) => {
      const { offsetX, offsetY } = event.nativeEvent;
      const camera = cameraRef.current;
      const { clientWidth, clientHeight } = event.currentTarget;
      return {
        x: camera.x + (offsetX - clientWidth / 2) / camera.zoom,
        y: camera.y + (offsetY - clientHeight / 2) / camera.zoom,
      };
    };
    const nodeAt = (event: ReactPointerEvent): LayoutNode | null => {
      const { x, y } = toWorld(event);
      const margin = 5 / cameraRef.current.zoom;
      const nodes = layoutRef.current?.nodes ?? [];
      for (let index = nodes.length - 1; index >= 0; index -= 1) {
        const node = nodes[index];
        if (
          node &&
          Math.hypot(node.x - x, node.y - y) <= nodeRadius(node) + margin
        )
          return node;
      }
      return null;
    };

    const endDrag = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag) return;
      if (drag.node) {
        drag.node.fx = null;
        drag.node.fy = null;
      }
      if (!drag.moved) propsRef.current.onSelect(drag.node?.id ?? null);
    };

    return (
      <canvas
        ref={canvasRef}
        className="graph-canvas"
        role="img"
        aria-label={`Mapa con ${props.graph.nodes.length} elementos y ${props.graph.edges.length} conexiones. La lista de al lado permite recorrerlos con el teclado.`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = {
            node: nodeAt(event),
            startX: event.clientX,
            startY: event.clientY,
            lastX: event.clientX,
            lastY: event.clientY,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) {
            const id = nodeAt(event)?.id ?? null;
            event.currentTarget.style.cursor = id ? "pointer" : "grab";
            if (id !== hoverRef.current) {
              hoverRef.current = id;
              schedule();
            }
            return;
          }
          if (
            !drag.moved &&
            Math.hypot(
              event.clientX - drag.startX,
              event.clientY - drag.startY,
            ) < 4
          )
            return;
          drag.moved = true;
          autoFitRef.current = false;
          if (drag.node) {
            const { x, y } = toWorld(event);
            drag.node.fx = x;
            drag.node.fy = y;
            const simulation = layoutRef.current?.simulation;
            simulation?.alpha(Math.max(simulation.alpha(), 0.3));
          } else {
            const camera = cameraRef.current;
            cameraRef.current = {
              ...camera,
              x: camera.x - (event.clientX - drag.lastX) / camera.zoom,
              y: camera.y - (event.clientY - drag.lastY) / camera.zoom,
            };
          }
          drag.lastX = event.clientX;
          drag.lastY = event.clientY;
          schedule();
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => {
          hoverRef.current = null;
          schedule();
        }}
        onDoubleClick={() => {
          const { selectedId, onOpen } = propsRef.current;
          if (selectedId) onOpen(selectedId);
        }}
      />
    );
  },
);
