export type KnowledgeNodeType =
  "note" | "folder" | "tag" | "course" | "missing";

export type KnowledgeNode = {
  /** Estable entre sesiones: `tipo:identificador`. */
  id: string;
  entityId: string;
  type: KnowledgeNodeType;
  title: string;
  degree: number;
};

export type KnowledgeEdgeType =
  "contains" | "links_to" | "tagged" | "course_material";

export type KnowledgeEdge = {
  source: string;
  target: string;
  type: KnowledgeEdgeType;
};

export type KnowledgeGraph = { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] };

export type GraphPosition = { nodeId: string; x: number; y: number };
