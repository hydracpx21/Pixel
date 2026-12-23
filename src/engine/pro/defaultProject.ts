import {
  DEFAULT_CAMERA,
  DEFAULT_LIGHT,
  DEFAULT_SKY,
  DEFAULT_SKYBOX,
  DEFAULT_WEATHER,
  DEFAULT_MATERIAL,
  DEFAULT_SCENE_TRANSITION,
  uid,
  type LightKind,
  type MaterialAsset,
  type NodeData,
  type ProjectData,
  type SceneData,
  type SceneSettings,
  type Workspace,
} from "./types";

const makeMaterial = (
  id: string,
  name: string,
  patch: Partial<MaterialAsset> = {},
): MaterialAsset => ({ ...DEFAULT_MATERIAL, id, name, ...patch });

const baseNode = (patch: Partial<NodeData> & Pick<NodeData, "id" | "name" | "type">): NodeData => ({
  parentId: null,
  children: [],
  visible: true,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  scripts: [],
  ...patch,
});

const light = (
  nodes: NodeData[],
  parentId: string,
  name: string,
  kind: LightKind,
  position: [number, number, number],
  patch: Partial<NonNullable<NodeData["light"]>> = {},
): NodeData => {
  const node = baseNode({
    id: uid(),
    name,
    type: "light",
    parentId,
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    light: { ...DEFAULT_LIGHT, kind, ...patch },
  });
  nodes.push(node);
  nodes.find((parent) => parent.id === parentId)?.children.push(node.id);
  return node;
};

const camera = (
  nodes: NodeData[],
  parentId: string,
  name: string,
  position: [number, number, number],
  rotation: [number, number, number],
  patch: Partial<NonNullable<NodeData["camera"]>> = {},
): NodeData => {
  const node = baseNode({
    id: uid(),
    name,
    type: "camera",
    parentId,
    transform: { position, rotation, scale: [1, 1, 1] },
    camera: { ...DEFAULT_CAMERA, ...patch },
  });
  nodes.push(node);
  nodes.find((parent) => parent.id === parentId)?.children.push(node.id);
  return node;
};

const settings = (patch: Partial<SceneSettings>): SceneSettings => ({
  background: "#8ccdf2",
  ambientColor: "#c7ddff",
  ambientIntensity: 0.35,
  fogEnabled: false,
  fogColor: "#b9d7ea",
  fogNear: 60,
  fogFar: 170,
  gridVisible: true,
  gridSize: 40,
  gridDivisions: 40,
  gravity: [0, -9.81, 0],
  physicsEnabled: true,
  physicsDebug: false,
  physicsIterations: 10,
  cameraPreview: false,
  sky: { ...DEFAULT_SKY },
  skybox: { ...DEFAULT_SKYBOX },
  weather: { ...DEFAULT_WEATHER },
  ...patch,
});

function create3DScene(): SceneData {
  const root = baseNode({ id: "root", name: "Mundo 3D", type: "root" });
  const environment = baseNode({ id: uid(), name: "Ambiente", type: "group", parentId: root.id });
  root.children.push(environment.id);
  const nodes: NodeData[] = [root, environment];

  light(nodes, environment.id, "Sol", "directional", [8, 14, 8], {
    intensity: 2.2,
    castShadow: true,
    shadowMapSize: 2048,
    color: "#fff2dc",
  });
  camera(nodes, root.id, "Câmera Principal", [8, 8, 20], [-15, 0, 0], {
    active: true,
    fov: 48,
    near: 0.1,
    far: 500,
  });

  return {
    id: "scene_3d",
    name: "Mundo 3D",
    workspace: "3d",
    nodes,
    clips: [],
    description: "Cena 3D inicial do projeto.",
    tags: ["inicial", "3d"],
    loadMode: "single",
    loadOnStart: false,
    order: 0,
    dependencies: [],
    connections: [],
    transition: { ...DEFAULT_SCENE_TRANSITION },
    settings: settings({ ambientIntensity: 0.55, ambientColor: "#cfe6ff" }),
  };
}

function create2DScene(): SceneData {
  const root = baseNode({ id: "root", name: "Mundo 2D", type: "root" });
  const nodes: NodeData[] = [root];

  light(nodes, root.id, "Luz 2D", "directional", [4, 8, 8], {
    intensity: 1.8,
    castShadow: true,
    shadowMapSize: 1024,
    color: "#fff0d0",
  });
  camera(nodes, root.id, "Câmera 2D", [0, 0, 12], [0, 0, 0], {
    active: true,
    projection: "orthographic",
    orthoSize: 11,
    near: 0.1,
    far: 60,
  });

  return {
    id: "scene_2d",
    name: "Mundo 2D",
    workspace: "2d",
    nodes,
    clips: [],
    description: "Cena 2D inicial do projeto.",
    tags: ["inicial", "2d"],
    loadMode: "single",
    loadOnStart: false,
    order: 1,
    dependencies: [],
    connections: [],
    transition: { ...DEFAULT_SCENE_TRANSITION },
    settings: settings({
      background: "#1b1236",
      ambientColor: "#a9c4ff",
      ambientIntensity: 0.65,
      gridSize: 24,
      gridDivisions: 24,
      gravity: [0, -16, 0],
    }),
  };
}

export function createEmptyScene(workspace: Workspace, name?: string): SceneData {
  const root = baseNode({
    id: uid(),
    name: workspace === "3d" ? "Cena 3D" : "Cena 2D",
    type: "root",
  });
  return {
    id: uid(),
    name: name?.trim() || (workspace === "3d" ? "Nova Cena 3D" : "Nova Cena 2D"),
    workspace,
    nodes: [root],
    clips: [],
    description: "",
    tags: [],
    loadMode: "single",
    loadOnStart: false,
    order: 0,
    dependencies: [],
    connections: [],
    transition: { ...DEFAULT_SCENE_TRANSITION },
    settings: settings(workspace === "2d" ? { gridSize: 24, gridDivisions: 24 } : {}),
  };
}

export function createDefaultProject(): ProjectData {
  return {
    version: 1,
    name: "Novo Projeto",
    activeSceneId: "scene_3d",
    mainSceneId: "scene_3d",
    scenes: [create3DScene(), create2DScene()],
    assets: {
      textures: [],
      materials: [
        makeMaterial("mat_default", "Material Padrão", {
          kind: "pbr",
          color: "#b8b8c4",
          roughness: 0.8,
        }),
      ],
      shaders: [],
      models: [],
      scripts: [],
      audio: [],
      folders: [],
    },
    plugins: [],
    render: { toneMapping: "aces", exposure: 1, shadowType: "pcf", pixelRatio: 1.5 },
  };
}
