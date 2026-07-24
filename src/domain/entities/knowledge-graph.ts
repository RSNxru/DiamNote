export type KnowledgeNodeType =
  | "knowledge_area"
  | "folder"
  | "note"
  | "course"
  | "module"
  | "attachment"
  | "certificate";

export type KnowledgeNode = {
  id: string;
  entityId: string;
  type: KnowledgeNodeType;
  title: string;
  parentId: string | null;
  relativePath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeEdgeType =
  | "contains"
  | "links_to"
  | "tag_related"
  | "course_material"
  | "semantic_related";

export type KnowledgeEdge = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  type: KnowledgeEdgeType;
};

export type GraphPosition = {
  nodeId: string;
  x: number;
  y: number;
  updatedAt: string;
};

export type KnowledgeGraph = { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] };

export interface KnowledgeGraphService {
  buildFromHierarchy(): Promise<KnowledgeGraph>;
  focusNode(nodeId: string): Promise<void>;
}
