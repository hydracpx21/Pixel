import { generateTexture } from "./textures";
import {
  DEFAULT_BODY,
  DEFAULT_CAMERA,
  DEFAULT_LIGHT,
  DEFAULT_MATERIAL,
  DEFAULT_SHADER_FRAGMENT,
  DEFAULT_SHADER_VERTEX,
  DEFAULT_SPRITE,
  uid,
  type AnimationClip,
  type AssetCollection,
  type BodyComponent,
  type LightKind,
  type MaterialAsset,
  type NodeData,
  type ProjectData,
  type SceneData,
  type SceneSettings,
  type ShaderAsset,
} from "./types";

const makeMaterial = (
  id: string,
  name: string,
  patch: Partial<MaterialAsset> = {},
): MaterialAsset => ({ ...DEFAULT_MATERIAL, id, name, ...patch });

const makeShader = (
  id: string,
  name: string,
  vertex: string,
  fragment: string,
  uniforms: ShaderAsset["uniforms"],
): ShaderAsset => ({
  id,
  name,
  vertex,
  fragment,
  uniforms,
  compileError: null,
});

const baseNode = (patch: Partial<NodeData> & Pick<NodeData, "id" | "name" | "type">): NodeData => ({
  parentId: null,
  children: [],
  visible: true,
  transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  scripts: [],
  ...patch,
});

interface BuildContext {
  nodes: NodeData[];
  byId: Map<string, NodeData>;
}

const attach = (ctx: BuildContext, parentId: string, node: NodeData): NodeData => {
  node.parentId = parentId;
  ctx.byId.get(parentId)?.children.push(node.id);
  ctx.nodes.push(node);
  ctx.byId.set(node.id, node);
  return node;
};

const group = (
  ctx: BuildContext,
  parentId: string,
  name: string,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): NodeData => {
  const node = baseNode({ id: uid(), name, type: "group", transform: { position, rotation, scale } });
  return attach(ctx, parentId, node);
};

const mesh = (
  ctx: BuildContext,
  parentId: string,
  name: string,
  primitive: NonNullable<NodeData["mesh"]>["primitive"],
  position: [number, number, number],
  scale: [number, number, number],
  materialId: string,
  rotation: [number, number, number] = [0, 0, 0],
  extra: { body?: Partial<BodyComponent>; castShadow?: boolean; receiveShadow?: boolean } = {},
): NodeData => {
  const node = baseNode({
    id: uid(),
    name,
    type: "mesh",
    transform: { position, rotation, scale },
    mesh: {
      primitive,
      materialId,
      modelAssetId: null,
      castShadow: extra.castShadow ?? true,
      receiveShadow: extra.receiveShadow ?? true,
    },
  });
  if (extra.body) node.body = { ...DEFAULT_BODY, enabled: true, ...extra.body };
  return attach(ctx, parentId, node);
};

const sprite = (
  ctx: BuildContext,
  parentId: string,
  name: string,
  position: [number, number, number],
  width: number,
  height: number,
  patch: Partial<NodeData["sprite"]>,
): NodeData => {
  const node = baseNode({
    id: uid(),
    name,
    type: "sprite",
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    sprite: { ...DEFAULT_SPRITE, width, height, ...patch },
  });
  return attach(ctx, parentId, node);
};

const light = (
  ctx: BuildContext,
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
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    light: { ...DEFAULT_LIGHT, kind, ...patch },
  });
  return attach(ctx, parentId, node);
};

const camera = (
  ctx: BuildContext,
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
    transform: { position, rotation, scale: [1, 1, 1] },
    camera: { ...DEFAULT_CAMERA, ...patch },
  });
  return attach(ctx, parentId, node);
};

const settings = (patch: Partial<SceneSettings>): SceneSettings => ({
  background: "#8ccdf2",
  ambientColor: "#c7ddff",
  ambientIntensity: 0.35,
  fogEnabled: false,
  fogColor: "#b9d7ea",
  fogNear: 60,
  fogFar: 170,
  gridVisible: false,
  gridSize: 40,
  gridDivisions: 40,
  gravity: [0, -9.81, 0],
  physicsEnabled: true,
  physicsDebug: false,
  physicsIterations: 10,
  cameraPreview: false,
  ...patch,
});

function create3DScene(): SceneData {
  const ctx: BuildContext = { nodes: [], byId: new Map() };
  const root = baseNode({ id: "root", name: "Mundo 3D", type: "root" });
  ctx.nodes.push(root);
  ctx.byId.set(root.id, root);

  const environment = group(ctx, root.id, "Ambiente");
  light(ctx, environment.id, "Sol", "directional", [10, 16, 9], {
    intensity: 2.6,
    castShadow: true,
    shadowMapSize: 2048,
    color: "#fff2dc",
  });

  mesh(ctx, root.id, "Céu", "sphere", [0, 0, 0], [420, 420, 420], "mat_sky3d", [0, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });
  mesh(ctx, root.id, "Lua", "sphere", [0, 26, -120], [5, 5, 5], "mat_moon", [0, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });
  mesh(ctx, root.id, "Brilho da Lua", "sphere", [0, 26, -120], [8, 8, 8], "mat_moon_glow", [0, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });

  const terrain = mesh(ctx, root.id, "Terreno", "plane", [0, 0, 0], [70, 70, 1], "mat_ground", [-90, 0, 0], {
    receiveShadow: true,
    castShadow: false,
    body: { shape: "plane", type: "static" },
  });
  terrain.mesh!.castShadow = false;

  const water = mesh(ctx, root.id, "Água", "plane", [7, 0.12, 4], [15, 10, 1], "mat_water", [-90, 0, 0], {
    castShadow: false,
    receiveShadow: false,
  });
  water.mesh!.castShadow = false;

  const castle = group(ctx, root.id, "Castelo", [9, 0, -12]);
  mesh(ctx, castle.id, "Plataforma", "cylinder", [0, 2, 0], [7.2, 4, 7.2], "mat_stone_dark", [0, 0, 0], {
    body: { shape: "box", type: "static" },
  });
  mesh(ctx, castle.id, "Muralha Norte", "box", [0, 5, -4], [11, 3, 0.7], "mat_stone");
  mesh(ctx, castle.id, "Muralha Sul", "box", [0, 5, 4], [11, 3, 0.7], "mat_stone");
  mesh(ctx, castle.id, "Muralha Leste", "box", [5.2, 5, 0], [0.7, 3, 8], "mat_stone");
  mesh(ctx, castle.id, "Muralha Oeste", "box", [-5.2, 5, 0], [0.7, 3, 8], "mat_stone");
  mesh(ctx, castle.id, "Portão", "box", [0, 5.2, 4.38], [2.6, 3, 0.24], "mat_wood");
  [
    [-5.2, -4],
    [5.2, -4],
    [-5.2, 4],
    [5.2, 4],
  ].forEach(([x, z], index) => {
    mesh(ctx, castle.id, `Torre ${index + 1}`, "cylinder", [x, 7.5, z], [1.7, 8, 1.7], "mat_stone");
    mesh(ctx, castle.id, `Telhado ${index + 1}`, "cone", [x, 12.6, z], [2.3, 2.6, 2.3], "mat_roof");
  });
  mesh(ctx, castle.id, "Donjon", "box", [0, 9.5, 0], [5, 9, 5], "mat_stone");
  mesh(ctx, castle.id, "Telhado do Donjon", "cone", [0, 15.9, 0], [3.9, 4.2, 3.9], "mat_roof2");
  mesh(ctx, castle.id, "Bandeira", "box", [0, 18.6, 0], [0.12, 1.6, 0.12], "mat_gold", [0, 0, 0], { castShadow: false });
  mesh(ctx, castle.id, "Estandarte", "box", [0.55, 19.1, 0], [1, 0.6, 0.06], "mat_flag", [0, 0, 0], { castShadow: false });

  const forest = group(ctx, root.id, "Floresta");
  [
    [-16, 8],
    [-12, 12],
    [-18, 2],
    [3, 9],
    [20, 6],
    [8, 12],
  ].forEach(([x, z], index) => {
    mesh(ctx, forest.id, `Tronco ${index + 1}`, "cylinder", [x, 1.1, z], [0.35, 2.2, 0.35], "mat_wood");
    mesh(ctx, forest.id, `Copa ${index + 1}`, "cone", [x, 3.1, z], [1.7, 2.8, 1.7], "mat_forest");
    mesh(ctx, forest.id, `Copa Alta ${index + 1}`, "cone", [x, 4.2, z], [1.25, 2.1, 1.25], "mat_forest_light");
  });

  const character = group(ctx, root.id, "Personagem", [-8, 0, 6], [0, 35, 0]);
  mesh(ctx, character.id, "Corpo", "capsule", [0, 1.3, 0], [0.55, 1.1, 0.55], "mat_cloth");
  mesh(ctx, character.id, "Cabeça", "sphere", [0, 2.55, 0], [0.58, 0.58, 0.58], "mat_skin");
  mesh(ctx, character.id, "Cabelo", "sphere", [0, 2.68, -0.05], [0.62, 0.42, 0.62], "mat_hair");
  mesh(ctx, character.id, "Capa", "box", [0, 1.35, -0.35], [1.3, 1.8, 0.18], "mat_cape");
  mesh(ctx, character.id, "Olho Esquerdo", "sphere", [-0.18, 2.6, 0.5], [0.09, 0.12, 0.06], "mat_hair", [0, 0, 0], {
    castShadow: false,
  });
  mesh(ctx, character.id, "Olho Direito", "sphere", [0.18, 2.6, 0.5], [0.09, 0.12, 0.06], "mat_hair", [0, 0, 0], {
    castShadow: false,
  });
  character.body = { ...DEFAULT_BODY, enabled: true, shape: "box", type: "static" };

  const crystal = mesh(ctx, root.id, "Cristal", "octahedron", [-3, 1.6, 3], [0.8, 1.2, 0.8], "mat_crystal", [0, 0, 0], {
    castShadow: true,
    receiveShadow: true,
  });

  mesh(ctx, root.id, "Caixote", "box", [-2, 4, 2], [1.4, 1.4, 1.4], "mat_wood", [12, 24, 0], {
    body: { shape: "box", type: "dynamic", mass: 1.2 },
  });
  mesh(ctx, root.id, "Esfera de Ouro", "sphere", [2, 6, 1], [0.9, 0.9, 0.9], "mat_gold", [0, 0, 0], {
    body: { shape: "sphere", type: "dynamic", mass: 2.4, restitution: 0.45 },
  });
  mesh(ctx, root.id, "Pedra", "sphere", [-5, 0.7, 9], [1.4, 0.9, 1.2], "mat_stone_dark", [0, 0, 0], {
    body: { shape: "sphere", type: "static" },
  });

  camera(ctx, root.id, "Câmera Principal", [5.5, 9, 30], [-9, 0, 0], {
    active: true,
    fov: 48,
    near: 0.1,
    far: 500,
  });

  const clip: AnimationClip = {
    id: "clip_crystal",
    name: "Cristal Girando",
    duration: 4,
    loop: true,
    autoplay: true,
    tracks: [
      {
        id: uid(),
        nodeId: crystal.id,
        property: "rotation",
        keys: [
          { id: uid(), time: 0, value: [0, 0, 0], easing: "linear" },
          { id: uid(), time: 4, value: [0, 360, 0], easing: "linear" },
        ],
      },
    ],
  };

  return {
    id: "scene_3d",
    name: "Mundo 3D",
    workspace: "3d",
    nodes: ctx.nodes,
    clips: [clip],
    settings: settings({ fogEnabled: true, background: "#8ccdf2", fogColor: "#c8e4f2", fogNear: 55, fogFar: 165, ambientIntensity: 0.58, ambientColor: "#cfe6ff" }),
  };
}

function create2DScene(): SceneData {
  const ctx: BuildContext = { nodes: [], byId: new Map() };
  const root = baseNode({ id: "root", name: "Mundo 2D", type: "root" });
  ctx.nodes.push(root);
  ctx.byId.set(root.id, root);

  sprite(ctx, root.id, "Céu", [0, 0, -10], 34, 19, { materialId: "mat2_sky" });

  sprite(ctx, root.id, "Montanhas", [0, -1.5, -8], 34, 11, { materialId: "mat2_mountains" });
  sprite(ctx, root.id, "Chão", [0, -8, -6], 34, 8, {
    materialId: "mat2_ground",
    receiveShadow: true,
  }).body = { ...DEFAULT_BODY, enabled: true, shape: "box", type: "static", friction: 0.8 };


  const character = group(ctx, root.id, "Personagem 2D", [-6.5, -4, 1]);
  sprite(ctx, character.id, "Capa 2D", [0, 0.9, -0.2], 1.2, 1.8, { materialId: "mat2_cape" });
  sprite(ctx, character.id, "Corpo 2D", [0, 0.6, 0], 1, 1.5, { materialId: "mat2_cloth" });
  sprite(ctx, character.id, "Cabeça 2D", [0, 1.75, 0], 0.85, 0.85, { materialId: "mat2_skin" });
  sprite(ctx, character.id, "Cabelo 2D", [0, 2.05, 0.05], 0.95, 0.5, { materialId: "mat2_hair" });
  sprite(ctx, character.id, "Olho 2D", [0, 1.78, 0.1], 0.5, 0.14, { materialId: "mat2_hair" });
  character.body = { ...DEFAULT_BODY, enabled: true, shape: "box", type: "static" };

  const crate1 = sprite(ctx, root.id, "Caixote 1", [1.5, -2.5, 0], 1.6, 1.6, {
    materialId: "mat2_crate",
    castShadow: true,
  });
  crate1.body = { ...DEFAULT_BODY, enabled: true, shape: "box", type: "dynamic", mass: 1.5, restitution: 0.2 };

  const crate2 = sprite(ctx, root.id, "Caixote 2", [4.2, -1, 0.2], 1.3, 1.3, {
    materialId: "mat2_crate",
    castShadow: true,
  });
  crate2.body = { ...DEFAULT_BODY, enabled: true, shape: "box", type: "dynamic", mass: 1, restitution: 0.3 };

  const crystal2d = sprite(ctx, root.id, "Cristal 2D", [-1.5, -2.8, 1.5], 1.1, 1.1, {
    materialId: "mat2_crystal",
  });
  crystal2d.scripts.push({ assetId: "script_bob", enabled: true });

  light(ctx, root.id, "Luz 2D", "directional", [4, 8, 8], {
    intensity: 1.8,
    castShadow: true,
    shadowMapSize: 1024,
    color: "#fff0d0",
  });

  camera(ctx, root.id, "Câmera 2D", [0, 0, 12], [0, 0, 0], {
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
    nodes: ctx.nodes,
    clips: [],
    settings: settings({
      background: "#1b1236",
      ambientColor: "#a9c4ff",
      ambientIntensity: 0.65,
      gridVisible: true,
      gridSize: 24,
      gridDivisions: 24,
      gravity: [0, -16, 0],
      fogEnabled: false,
    }),
  };
}

export function createDefaultProject(): ProjectData {
  const grass = generateTexture("checker", "#5fae53", "#589f4c", 256);
  const grass2d = generateTexture("noise", "#71c45e", "#4c9445", 256);
  const stone = generateTexture("noise", "#a3adb2", "#7d878c", 256);
  const wood = generateTexture("checker", "#9a6b42", "#7a4f2d", 256);
  const sky = generateTexture("sky", "#63b8ea", "#dff3ff", 512);
  const mountains = generateTexture("mountains", "#6f8fb2", "#456180", 512);
  const crate = generateTexture("grid", "#b5814e", "#8a5b32", 256);

  const textures: AssetCollection["textures"] = [
    {
      id: "tex_grass",
      name: "Grama",
      dataUrl: (grass2d.dataUrl || grass.dataUrl),
      width: grass2d.width,
      height: grass2d.height,
      wrap: "repeat",
      filter: "linear",
      repeatX: 12,
      repeatY: 12,
      generator: { kind: "noise", colorA: "#71c45e", colorB: "#4c9445", size: 256 },
    },
    {
      id: "tex_stone",
      name: "Pedra",
      dataUrl: stone.dataUrl,
      width: stone.width,
      height: stone.height,
      wrap: "repeat",
      filter: "linear",
      repeatX: 2,
      repeatY: 2,
      generator: { kind: "noise", colorA: "#a3adb2", colorB: "#7d878c", size: 256 },
    },
    {
      id: "tex_wood",
      name: "Madeira",
      dataUrl: wood.dataUrl,
      width: wood.width,
      height: wood.height,
      wrap: "repeat",
      filter: "nearest",
      repeatX: 1,
      repeatY: 1,
      generator: { kind: "checker", colorA: "#9a6b42", colorB: "#7a4f2d", size: 256 },
    },
    {
      id: "tex_sky",
      name: "Céu 2D",
      dataUrl: sky.dataUrl,
      width: sky.width,
      height: sky.height,
      wrap: "clamp",
      filter: "linear",
      repeatX: 1,
      repeatY: 1,
      generator: { kind: "sky", colorA: "#63b8ea", colorB: "#dff3ff", size: 512 },
    },
    {
      id: "tex_mountains",
      name: "Montanhas 2D",
      dataUrl: mountains.dataUrl,
      width: mountains.width,
      height: mountains.height,
      wrap: "clamp",
      filter: "linear",
      repeatX: 1,
      repeatY: 1,
      generator: { kind: "mountains", colorA: "#6f8fb2", colorB: "#456180", size: 512 },
    },
    {
      id: "tex_crate",
      name: "Caixote",
      dataUrl: crate.dataUrl,
      width: crate.width,
      height: crate.height,
      wrap: "repeat",
      filter: "nearest",
      repeatX: 1,
      repeatY: 1,
      generator: { kind: "grid", colorA: "#b5814e", colorB: "#8a5b32", size: 256 },
    },
  ];

  const materials: AssetCollection["materials"] = [
    makeMaterial("mat_ground", "Grama", {
      kind: "pbr",
      color: "#71c45e",
      roughness: 0.96,
      textureId: "tex_grass",
    }),
    makeMaterial("mat_stone", "Pedra", {
      kind: "toon",
      color: "#a3adb2",
      roughness: 0.9,
      textureId: "tex_stone",
    }),
    makeMaterial("mat_stone_dark", "Pedra Escura", { kind: "toon", color: "#7c858a", roughness: 0.92 }),
    makeMaterial("mat_roof", "Telhado Azul", { kind: "toon", color: "#2f6fd0", roughness: 0.5 }),
    makeMaterial("mat_roof2", "Telhado Claro", { kind: "toon", color: "#4f8ef0", roughness: 0.5 }),
    makeMaterial("mat_wood", "Madeira", {
      kind: "toon",
      color: "#9a6b42",
      roughness: 0.85,
      textureId: "tex_wood",
    }),
    makeMaterial("mat_forest", "Floresta", { kind: "toon", color: "#2f7a43" }),
    makeMaterial("mat_forest_light", "Floresta Clara", { kind: "toon", color: "#3f9450" }),
    makeMaterial("mat_skin", "Pele", { kind: "toon", color: "#f0c7a1" }),
    makeMaterial("mat_hair", "Cabelo", { kind: "pbr", color: "#1b1b24", roughness: 0.75 }),
    makeMaterial("mat_cloth", "Tecido", { kind: "pbr", color: "#232a3d", roughness: 0.9 }),
    makeMaterial("mat_cape", "Capa", { kind: "toon", color: "#b53f3f" }),
    makeMaterial("mat_gold", "Ouro", { kind: "pbr", color: "#d9a441", metalness: 0.95, roughness: 0.25 }),
    makeMaterial("mat_flag", "Estandarte", { kind: "toon", color: "#e04f4f" }),
    makeMaterial("mat_crystal", "Cristal", {
      kind: "pbr",
      color: "#4fd6ff",
      metalness: 0.2,
      roughness: 0.15,
      emissive: "#1a9dcc",
      emissiveIntensity: 1.2,
      transparent: true,
      opacity: 0.88,
    }),
    makeMaterial("mat_water", "Água (shader)", {
      kind: "shader",
      shaderId: "shader_water",
      color: "#2fa8d8",
    }),
    makeMaterial("mat_sky3d", "Céu 3D", { kind: "shader", shaderId: "shader_sky", color: "#ffffff" }),
    makeMaterial("mat_moon", "Lua", { kind: "unlit", color: "#fff4cf" }),
    makeMaterial("mat_moon_glow", "Brilho da Lua", {
      kind: "unlit",
      color: "#bfe6ff",
      opacity: 0.16,
      transparent: true,
      side: "double",
    }),
    makeMaterial("mat2_sky", "Céu 2D", { kind: "unlit", color: "#ffffff", textureId: "tex_sky" }),
    makeMaterial("mat2_mountains", "Montanhas 2D", {
      kind: "unlit",
      color: "#ffffff",
      textureId: "tex_mountains",
      transparent: true,
    }),
    makeMaterial("mat2_ground", "Chão 2D", {
      kind: "pbr",
      color: "#86d46c",
      roughness: 0.95,
      textureId: "tex_grass",
    }),
    makeMaterial("mat2_crate", "Caixote 2D", {
      kind: "pbr",
      color: "#d8a76b",
      roughness: 0.8,
      textureId: "tex_crate",
    }),
    makeMaterial("mat2_cloth", "Tecido 2D", { kind: "pbr", color: "#2f3c63", roughness: 0.9 }),
    makeMaterial("mat2_skin", "Pele 2D", { kind: "pbr", color: "#f0c7a1", roughness: 0.8 }),
    makeMaterial("mat2_hair", "Cabelo 2D", { kind: "pbr", color: "#1a1a24", roughness: 0.8 }),
    makeMaterial("mat2_cape", "Capa 2D", { kind: "pbr", color: "#c4463f", roughness: 0.9 }),
    makeMaterial("mat2_cloud", "Nuvem 2D", { kind: "unlit", color: "#f2fbff" }),
    makeMaterial("mat2_sun", "Sol 2D", { kind: "unlit", color: "#ffe9a0" }),
    makeMaterial("mat2_crystal", "Cristal 2D", { kind: "unlit", color: "#59d7ff" }),
  ];

  const waterShader = makeShader(
    "shader_water",
    "Água Animada",
    `uniform float uTime;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  p.z += sin(p.x * 1.6 + uTime * 1.8) * 0.12;
  p.z += cos(p.y * 2.2 + uTime * 1.2) * 0.08;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    `uniform float uTime;
uniform vec3 uColor;
uniform vec3 uDeep;
varying vec2 vUv;
void main() {
  float wave = sin(vUv.x * 24.0 + uTime * 2.0) * 0.5 + 0.5;
  vec3 col = mix(uDeep, uColor, wave * 0.55 + 0.25);
  float foam = smoothstep(0.92, 1.0, sin(vUv.y * 30.0 + uTime * 1.4) * 0.5 + 0.5);
  col += foam * 0.22;
  gl_FragColor = vec4(col, 0.86);
}`,
    [
      { name: "uTime", type: "float", value: 0 },
      { name: "uColor", type: "color", value: "#3fc4ef" },
      { name: "uDeep", type: "color", value: "#14618f" },
    ],
  );

  const skyShader = makeShader(
    "shader_sky",
    "Céu Anime",
    `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    `uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uSun;
uniform float uTime;
varying vec2 vUv;
void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(uBottom, uTop, pow(h, 0.82));
  float sun = smoothstep(0.17, 0.0, distance(vUv, vec2(0.82, 0.78)));
  col += uSun * sun * 0.9;
  float band = sin(vUv.x * 16.0 + uTime * 0.05) * 0.5 + 0.5;
  float clouds = smoothstep(0.72, 0.96, band) * smoothstep(0.30, 0.55, h) * smoothstep(0.92, 0.62, h);
  col = mix(col, vec3(1.0), clouds * 0.22);
  gl_FragColor = vec4(col, 1.0);
}`,
    [
      { name: "uTop", type: "color", value: "#3f86d6" },
      { name: "uBottom", type: "color", value: "#dff1ff" },
      { name: "uSun", type: "color", value: "#ffe9a8" },
      { name: "uTime", type: "float", value: 0 },
    ],
  );

  const shaders: AssetCollection["shaders"] = [
    waterShader,
    skyShader,
    makeShader("shader_custom", "Shader Personalizado", DEFAULT_SHADER_VERTEX, DEFAULT_SHADER_FRAGMENT, [
      { name: "uTime", type: "float", value: 0 },
      { name: "uColor", type: "color", value: "#ffffff" },
      { name: "uTexture", type: "texture", value: "" },
    ]),
  ];

  const scripts: AssetCollection["scripts"] = [
    {
      id: "script_spin",
      name: "girar.js",
      compileError: null,
      code: `// Rotaciona o nó continuamente em Y.
return {
  start(api) {
    api.log("girar.js iniciado em " + api.node.name);
  },
  update(api, dt) {
    const r = api.node.rotation;
    api.node.setRotation(r[0], r[1] + dt * 75, r[2]);
  },
};`,
    },
    {
      id: "script_bob",
      name: "flutuar.js",
      compileError: null,
      code: `// Faz o nó flutuar e girar levemente.
let baseY = null;
return {
  start(api) {
    baseY = api.node.position[1];
  },
  update(api, dt) {
    const p = api.node.position;
    api.node.setPosition(p[0], baseY + Math.sin(api.time * 2.4) * 0.25, p[2]);
    api.node.setRotation(0, 0, Math.sin(api.time * 1.8) * 8);
  },
};`,
    },
  ];

  return {
    version: 1,
    name: "Projeto Anime",
    activeSceneId: "scene_3d",
    scenes: [create3DScene(), create2DScene()],
    assets: {
      textures,
      materials,
      shaders,
      models: [],
      scripts,
      audio: [],
    },
    render: { toneMapping: "aces", exposure: 1, shadowType: "pcf", pixelRatio: 1 },
  };
}
