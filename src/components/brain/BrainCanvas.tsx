import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
  createBrainScene,
  type BrainScene,
} from "@/components/brain/brain-scene";
import type { GraphCanvasHandle } from "@/components/brain/GraphCanvas";
import type {
  GraphPosition,
  KnowledgeGraph,
} from "@/domain/entities/knowledge-graph";

type BrainCanvasProps = {
  graph: KnowledgeGraph;
  /** Lugares del mapa plano; `null` para el cerebro en 3D. Se lee al montar. */
  flat: GraphPosition[] | null;
  selectedId: string | null;
  /** Lo que coincide con la búsqueda; `null` cuando no se busca. */
  matches: ReadonlySet<string> | null;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onSettled: (positions: GraphPosition[]) => void;
  onFailure: () => void;
};

export const BrainCanvas = forwardRef<GraphCanvasHandle, BrainCanvasProps>(
  function BrainCanvas(props, ref) {
    const { graph, selectedId, matches } = props;
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<BrainScene | null>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      try {
        const { flat } = propsRef.current;
        sceneRef.current = createBrainScene(
          container,
          {
            onSelect: (id) => propsRef.current.onSelect(id),
            onOpen: (id) => propsRef.current.onOpen(id),
            onSettled: (positions) => propsRef.current.onSettled(positions),
            onFailure: () => propsRef.current.onFailure(),
          },
          flat && new Map(flat.map((place) => [place.nodeId, place])),
        );
      } catch {
        container.replaceChildren();
        propsRef.current.onFailure();
      }
      return () => {
        sceneRef.current?.dispose();
        sceneRef.current = null;
      };
    }, []);

    useEffect(() => sceneRef.current?.setGraph(graph), [graph]);
    // La búsqueda crea un conjunto nuevo en cada dibujo: se compara su contenido.
    const matchKey = matches ? [...matches].join("\n") : null;
    useEffect(
      () =>
        sceneRef.current?.setState({
          selectedId,
          matches: propsRef.current.matches,
        }),
      [graph, matchKey, selectedId],
    );

    useImperativeHandle(ref, () => ({
      fit: () => sceneRef.current?.fit(),
      zoomBy: (factor) => sceneRef.current?.zoomBy(factor),
    }));

    return (
      <div
        ref={containerRef}
        className="brain-canvas"
        role="img"
        aria-label={`${props.flat ? "Mapa" : "Cerebro en 3D"} con ${graph.nodes.length} elementos y ${graph.edges.length} conexiones. La lista de al lado permite recorrerlos con el teclado.`}
      />
    );
  },
);
