import { createDefaultProject } from "../engine/pro/defaultProject";
import { createUIComponent } from "../engine/pro/uiResources";
import {
  DEFAULT_BODY,
  DEFAULT_TERRAIN,
  uid,
  type NodeData,
  type ProjectData,
  type SceneData,
  type TerrainComponent,
  type TextureAsset,
  type UIComponent,
  type UIKind,
} from "../engine/pro/types";

export type TemplateId = "empty3d" | "terrain" | "physics" | "empty2d" | "hud";

export interface ProjectTemplate {
  id: TemplateId;
  name: string;
  tagline: string;
  description: string;
  workspace: "3d" | "2d";
  features: string[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: "empty3d",
    name: "Mundo 3D",
    tagline: "Ponto de partida",
    description: "Cena 3D limpa com câmera, luz solar, céu dinâmico e grade infinita.",
    workspace: "3d",
    features: ["Câmera principal", "Luz direcional", "Céu e atmosfera", "Grade infinita"],
  },
  {
    id: "terrain",
    name: "Terreno Esculpível",
    tagline: "Mundo aberto",
    description: "Terreno procedural pronto para esculpir com pincel, além de sol e câmera.",
    workspace: "3d",
    features: ["Terreno 64×64", "Pincel de escultura", "Luz solar", "Câmera de cena"],
  },
  {
    id: "physics",
    name: "Laboratório de Física",
    tagline: "Simulação",
    description: "Chão estático e caixas dinâmicas com corpos rígidos já configurados.",
    workspace: "3d",
    features: ["Corpos rígidos", "Chão estático", "Caixas dinâmicas", "Gravidade"],
  },
  {
    id: "empty2d",
    name: "Jogo 2D",
    tagline: "Cena 2D",
    description: "Cena 2D com jogador, tilemap, HUD de exemplo e câmera ortográfica.",
    workspace: "2d",
    features: ["Sprite do jogador", "Tilemap", "HUD de exemplo", "Câmera ortográfica"],
  },
  {
    id: "hud",
    name: "Interface / HUD",
    tagline: "UI de jogo",
    description: "HUD inicial com painel, título, barra de vida e botão posicionados.",
    workspace: "2d",
    features: ["Painel", "Título", "Barra de vida", "Botão"],
  },
];

const sceneById = (project: ProjectData, workspace: "3d" | "2d"): SceneData =>
  project.scenes.find((scene) => scene.workspace === workspace) ?? project.scenes[0];

const addNode = (scene: SceneData, node: NodeData): NodeData => {
  scene.nodes.push(node);
  const parent = node.parentId ? scene.nodes.find((item) => item.id === node.parentId) : null;
  parent?.children.push(node.id);
  return node;
};

const baseNode = (name: string, parentId: string, patch: Partial<NodeData> = {}): NodeData => ({
  id: uid(),
  name,
  type: "mesh",
  parentId,
  children: [],
  visible: true,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  scripts: [],
  ...patch,
});

const terrainNode = (scene: SceneData, rootId: string): NodeData =>
  addNode(
    scene,
    baseNode("Terreno", rootId, {
      mesh: {
        primitive: "terrain",
        materialId: "mat_default",
        modelAssetId: null,
        castShadow: false,
        receiveShadow: true,
      },
      terrain: { ...DEFAULT_TERRAIN } as TerrainComponent,
    }),
  );

const boxNode = (
  scene: SceneData,
  rootId: string,
  name: string,
  position: [number, number, number],
  scale: [number, number, number],
  dynamic: boolean,
): NodeData =>
  addNode(
    scene,
    baseNode(name, rootId, {
      mesh: {
        primitive: "box",
        materialId: "mat_default",
        modelAssetId: null,
        castShadow: true,
        receiveShadow: true,
      },
      body: {
        ...DEFAULT_BODY,
        enabled: true,
        type: dynamic ? "dynamic" : "static",
        shape: "box",
        mass: dynamic ? 1 : 0,
        debug: true,
      },
      transform: { position, rotation: [0, 0, 0], scale },
    }),
  );

const uiNode = (
  scene: SceneData,
  rootId: string,
  kind: UIKind,
  name: string,
  position: [number, number, number],
  patch: Partial<UIComponent> = {},
): NodeData =>
  addNode(
    scene,
    baseNode(name, rootId, {
      type: "ui",
      ui: { ...createUIComponent(kind), ...patch },
      transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    }),
  );

export function buildTemplateProject(template: TemplateId, name: string): ProjectData {
  const project = createDefaultProject();
  project.name = name;
  const scene3d = sceneById(project, "3d");
  const scene2d = sceneById(project, "2d");
  const root3d = scene3d.nodes.find((node) => node.type === "root")?.id ?? scene3d.nodes[0].id;
  const root2d = scene2d.nodes.find((node) => node.type === "root")?.id ?? scene2d.nodes[0].id;

  if (template === "terrain") {
    terrainNode(scene3d, root3d);
    const camera = scene3d.nodes.find((node) => node.type === "camera");
    if (camera) {
      camera.transform.position = [22, 16, 30];
      camera.transform.rotation = [-18, 32, 0];
    }
  } else if (template === "physics") {
    boxNode(scene3d, root3d, "Chão", [0, -0.25, 0], [24, 0.5, 24], false);
    for (let index = 0; index < 6; index += 1) {
      boxNode(
        scene3d,
        root3d,
        `Caixa ${index + 1}`,
        [((index % 3) - 1) * 1.6, 0.75 + Math.floor(index / 3) * 1.6, 0],
        [1, 1, 1],
        true,
      );
    }
    const camera = scene3d.nodes.find((node) => node.type === "camera");
    if (camera) {
      camera.transform.position = [7, 5, 12];
      camera.transform.rotation = [-16, 20, 0];
    }
  } else if (template === "hud") {
    scene2d.settings.background = "#0b1018";
    project.activeSceneId = scene2d.id;
    project.mainSceneId = scene2d.id;
    uiNode(scene2d, root2d, "panel", "HUD", [0, 0, 0], {
      width: 520,
      height: 180,
      background: "#0b1220",
      borderColor: "#263247",
      radius: 14,
      opacity: 0.94,
    });
    uiNode(scene2d, root2d, "text", "Título", [-140, 54, 1], {
      text: "REAL ENGINE",
      fontSize: 30,
      fontWeight: 700,
      color: "#ffb37a",
      width: 320,
      background: "transparent",
    });
    uiNode(scene2d, root2d, "progress", "Vida", [-110, -12, 1], {
      width: 300,
      height: 20,
      value: 78,
      color: "#ff7a45",
    });
    uiNode(scene2d, root2d, "button", "Jogar", [140, -20, 1], {
      text: "Jogar",
      width: 150,
      height: 46,
      background: "#ff7a45",
      borderColor: "#ff9a6b",
    });
  } else if (template === "empty2d") {
    scene2d.settings.background = "#0b1018";
    project.activeSceneId = scene2d.id;
    project.mainSceneId = scene2d.id;
    uiNode(scene2d, root2d, "panel", "Fundo", [0, 0, 0], {
      width: 1100,
      height: 560,
      background: "#101a29",
      borderColor: "#223149",
      radius: 18,
      opacity: 1,
    });
    uiNode(scene2d, root2d, "text", "Título", [0, 214, 1], {
      text: "JOGO 2D",
      width: 460,
      fontSize: 46,
      fontWeight: 700,
      color: "#f3f6fb",
      background: "transparent",
      align: "center",
    });
    uiNode(scene2d, root2d, "text", "Subtítulo", [0, 172, 1], {
      text: "Sprite, tilemap e HUD prontos para editar",
      width: 520,
      fontSize: 16,
      fontWeight: 500,
      color: "#8fa4c0",
      background: "transparent",
      align: "center",
    });
    uiNode(scene2d, root2d, "tilemap", "Plataforma", [0, -188, 1], {
      width: 736,
      height: 64,
      tileColumns: 23,
      tileRows: 2,
      tileSize: 32,
      color: "#314767",
      tiles: Array.from({ length: 46 }, (_, index) => (index >= 23 ? 1 : 0)),
    });
    const playerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 64"><rect x="2" y="2" width="44" height="60" rx="11" fill="#ff7a45"/><rect x="11" y="11" width="26" height="5" rx="2.5" fill="#ffb08a"/><circle cx="17" cy="24" r="4.6" fill="#1b2333"/><circle cx="31" cy="24" r="4.6" fill="#1b2333"/><rect x="16" y="37" width="16" height="4.6" rx="2.3" fill="#1b2333"/></svg>`;
    const playerTexture: TextureAsset = {
      id: uid(),
      name: "Jogador",
      dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(playerSvg)}`,
      width: 48,
      height: 64,
      wrap: "clamp",
      filter: "linear",
      repeatX: 1,
      repeatY: 1,
      generator: null,
    };
    project.assets.textures.push(playerTexture);
    uiNode(scene2d, root2d, "sprite", "Jogador", [-150, -122, 2], {
      width: 46,
      height: 62,
      textureId: playerTexture.id,
      color: "#ff7a45",
      background: "#ff7a45",
      borderColor: "#ffb08a",
      borderWidth: 2,
      radius: 11,
    });
    uiNode(scene2d, root2d, "shape", "Moeda", [142, -96, 2], {
      width: 26,
      height: 26,
      shape: "ellipse",
      background: "#ffd166",
      borderColor: "#ffe6a3",
      borderWidth: 2,
      radius: 13,
    });
    uiNode(scene2d, root2d, "text", "Pontos", [0, -246, 2], {
      text: "0 pts",
      width: 160,
      fontSize: 18,
      fontWeight: 600,
      color: "#ffd166",
      background: "transparent",
      align: "center",
    });
  }

  return project;
}
