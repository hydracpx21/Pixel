import type {
  AnimationClip,
  AssetKind,
  EditorSelection,
  NodeData,
  NodeType,
  Selection,
  Workspace,
} from "../../engine/pro/types";

export interface TreeViewNode {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  uiKind?: string;
  expandable: boolean;
  children: TreeViewNode[];
}

export interface NodeViewSelection {
  kind: "node";
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  node: NodeData;
  workspace: Workspace;
}

export interface AssetViewSelection {
  kind: "asset";
  id: string;
  name: string;
  assetKind: AssetKind;
}

export type StudioSelection = NodeViewSelection | AssetViewSelection;

export interface AssetItemView {
  id: string;
  name: string;
  folder: AssetKind;
  preview?: string;
  meta?: string;
}

export interface AssetFolderView {
  id: string;
  name: string;
  items: AssetItemView[];
}

export interface AnimationView {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  autoplay: boolean;
  tracks: AnimationClip["tracks"];
}

export interface StatsView {
  fps: number;
  cpuMs: number;
  gpuMs: number;
  triangles: number;
  drawCalls: number;
  memoryUsed: number;
  memoryTotal: number;
  nodes: number;
}

export const toTree = (node: {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  children: Array<{ id: string; name: string; type: NodeType; visible: boolean; children: unknown[] }>;
}): TreeViewNode => ({
  id: node.id,
  name: node.name,
  type: node.type,
  visible: node.visible,
  uiKind: "uiKind" in node ? (node as { uiKind?: string }).uiKind : undefined,
  expandable: node.children.length > 0,
  children: node.children.map((child) => toTree(child as never)),
});

export const toSelection = (selection: EditorSelection | null): StudioSelection | null => {
  if (!selection) return null;
  if (selection.kind === "asset") {
    return { kind: "asset", id: selection.assetId, name: selection.assetId, assetKind: selection.assetKind };
  }
  const node: Selection = selection;
  return {
    kind: "node",
    id: node.node.id,
    name: node.node.name,
    type: node.node.type,
    visible: node.node.visible,
    position: node.node.transform.position,
    rotation: node.node.transform.rotation,
    scale: node.node.transform.scale,
    node: node.node,
    workspace: node.workspace,
  };
};
