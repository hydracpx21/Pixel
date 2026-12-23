export type Workspace = "3d" | "2d";

export type NodeType =
  | "root"
  | "group"
  | "mesh"
  | "light"
  | "camera"
  | "sprite"
  | "audio"
  | "particles"
  | "folder"
  | "ui";

export type PrimitiveKind =
  | "box"
  | "sphere"
  | "plane"
  | "cylinder"
  | "cone"
  | "torus"
  | "capsule"
  | "octahedron"
  | "terrain"
  | "model";

export type LightKind = "ambient" | "directional" | "point" | "spot";

export type BodyType = "static" | "dynamic" | "kinematic";
export type BodyShape = "box" | "sphere" | "circle" | "plane";

export type AssetKind =
  | "textures"
  | "materials"
  | "shaders"
  | "models"
  | "scripts"
  | "audio";

export type AssetFolderKind = AssetKind | "scenes" | "animations";

export interface AssetFolder {
  id: string;
  name: string;
  kind: AssetFolderKind;
  parentId: string | null;
}

export type UIKind =
  | "sprite"
  | "image"
  | "text"
  | "button"
  | "panel"
  | "container"
  | "progress"
  | "scrollbar"
  | "textfield"
  | "checkbox"
  | "radio"
  | "slider"
  | "tilemap"
  | "camera2d"
  | "animation2d"
  | "shape";

export interface UIComponent {
  kind: UIKind;
  width: number;
  height: number;
  text: string;
  textureId: string | null;
  color: string;
  background: string;
  borderColor: string;
  borderWidth: number;
  radius: number;
  fontSize: number;
  fontWeight: number;
  align: "left" | "center" | "right";
  value: number;
  min: number;
  max: number;
  step: number;
  checked: boolean;
  options: string[];
  selected: number;
  direction: "horizontal" | "vertical";
  scrollValue: number;
  tileSize: number;
  tileColumns: number;
  tileRows: number;
  tiles: number[];
  animationClipId: string | null;
  frameRate: number;
  frames: string[];
  shape: "rect" | "ellipse";
  opacity: number;
}

export interface TerrainComponent {
  size: number;
  segments: number;
  height: number;
  roughness: number;
  seed: number;
  /** Per-vertex heights produced by the sculpt brush, indexed row-major on the terrain grid. */
  heights?: number[];
}

export type TerrainBrushMode = "raise" | "lower" | "smooth" | "flatten";

export interface TerrainBrushConfig {
  mode: TerrainBrushMode;
  radius: number;
  strength: number;
}

export interface MeshComponent {
  primitive: PrimitiveKind;
  materialId: string | null;
  modelAssetId: string | null;
  modelClip?: string | null;
  partTextures?: Record<string, string>;
  autoRig?: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface LightComponent {
  kind: LightKind;
  color: string;
  intensity: number;
  range: number;
  angle: number;
  penumbra: number;
  decay: number;
  castShadow: boolean;
  shadowMapSize: number;
  shadowBias: number;
  shadowNormalBias: number;
  shadowRadius: number;
}

export interface CameraComponent {
  projection: "perspective" | "orthographic";
  fov: number;
  near: number;
  far: number;
  orthoSize: number;
  active: boolean;
}

export interface SpriteComponent {
  materialId: string | null;
  width: number;
  height: number;
  flipX: boolean;
  flipY: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
}

export interface BodyComponent {
  enabled: boolean;
  type: BodyType;
  shape: BodyShape;
  mass: number;
  friction: number;
  restitution: number;
  gravityScale: number;
  linearDamping: number;
  angularDamping: number;
  debug: boolean;
  offsetY: number;
}

export interface AudioComponent {
  assetId: string | null;
  volume: number;
  loop: boolean;
  autoplay: boolean;
}

export interface PlayerComponent {
  enabled: boolean;
  speed: number;
  sprintMultiplier: number;
  jumpVelocity: number;
  gravity: number;
  eyeHeight: number;
  cameraMode: "first" | "third";
  cameraDistance: number;
  cameraHeight: number;
  cameraFov: number;
  lookSensitivity: number;
  rotateToMove: boolean;
}

export interface ParticleComponent {
  count: number;
  color: string;
  size: number;
  speed: number;
  spread: number;
  lifetime: number;
  gravity: number;
}

export interface ScriptRef {
  assetId: string;
  enabled: boolean;
}

export interface NodeData {
  id: string;
  name: string;
  type: NodeType;
  parentId: string | null;
  children: string[];
  visible: boolean;
  transform: {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  };
  mesh?: MeshComponent;
  terrain?: TerrainComponent;
  light?: LightComponent;
  camera?: CameraComponent;
  sprite?: SpriteComponent;
  body?: BodyComponent;
  audio?: AudioComponent;
  particles?: ParticleComponent;
  player?: PlayerComponent;
  ui?: UIComponent;
  bonePose?: Record<string, BoneTransform>;
  scripts: ScriptRef[];
}

export type TrackProperty =
  | "position"
  | "rotation"
  | "scale"
  | "opacity"
  | "color"
  | "visible";

export interface Keyframe {
  id: string;
  time: number;
  value: number[] | string | boolean | number;
  easing: "linear" | "step" | "ease" | "easeIn" | "easeOut" | "easeInOut";
}

export interface AnimTrack {
  id: string;
  nodeId: string;
  property: TrackProperty;
  boneName?: string | null;
  keys: Keyframe[];
}

export interface AnimationClip {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  autoplay: boolean;
  fps?: number;
  folderId?: string | null;
  tracks: AnimTrack[];
}

export type AnimationTreeParameterType = "bool" | "float" | "trigger";
export type AnimationTreeConditionType = "auto" | "bool" | "float" | "trigger";
export type AnimationTreeCompare = "==" | "!=" | ">" | ">=" | "<" | "<=";

export interface AnimationTreeParameter {
  id: string;
  name: string;
  type: AnimationTreeParameterType;
  value: number | boolean;
}

export interface AnimationTreeState {
  id: string;
  name: string;
  clipId: string;
  position: [number, number];
  speed: number;
}

export interface AnimationTreeTransition {
  id: string;
  from: string;
  to: string;
  duration: number;
  condition: AnimationTreeConditionType;
  parameterId: string | null;
  compare: AnimationTreeCompare;
  value: number | boolean;
}

export interface AnimationTree {
  enabled: boolean;
  startStateId: string | null;
  states: AnimationTreeState[];
  transitions: AnimationTreeTransition[];
  parameters: AnimationTreeParameter[];
}

export const DEFAULT_ANIMATION_TREE: AnimationTree = {
  enabled: true,
  startStateId: null,
  states: [],
  transitions: [],
  parameters: [],
};

export interface TextureAsset {
  id: string;
  name: string;
  folderId?: string | null;
  dataUrl: string;
  width: number;
  height: number;
  wrap: "repeat" | "clamp" | "mirror";
  filter: "nearest" | "linear";
  repeatX: number;
  repeatY: number;
  generator: null | {
    kind: "checker" | "gradient" | "noise" | "grid" | "mountains" | "sky";
    colorA: string;
    colorB: string;
    size: number;
  };
}

export interface MaterialAsset {
  id: string;
  name: string;
  folderId?: string | null;
  kind: "pbr" | "toon" | "unlit" | "shader";
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
  opacity: number;
  transparent: boolean;
  wireframe: boolean;
  side: "front" | "back" | "double";
  flatShading: boolean;
  textureId: string | null;
  shaderId: string | null;
  normalTextureId?: string | null;
  roughnessTextureId?: string | null;
  metalnessTextureId?: string | null;
  aoTextureId?: string | null;
  emissiveTextureId?: string | null;
  opacityTextureId?: string | null;
  textureScaleX?: number;
  textureScaleY?: number;
  textureOffsetX?: number;
  textureOffsetY?: number;
  normalScale?: number;
  aoIntensity?: number;
  alphaTest?: number;
  depthWrite?: boolean;
  outlineColor?: string;
  outlineWidth?: number;
  outlineOpacity?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenColor?: string;
  sheenRoughness?: number;
  transmission?: number;
  thickness?: number;
  ior?: number;
  attenuationColor?: string;
  attenuationDistance?: number;
  specularIntensity?: number;
  specularColor?: string;
  envMapIntensity?: number;
  toonSteps?: number;
  toonRimColor?: string;
  toonRimStrength?: number;
  toonSpecularStrength?: number;
}

export type ShaderUniformType = "float" | "color" | "texture";

export interface ShaderUniform {
  name: string;
  type: ShaderUniformType;
  value: number | string;
}

export interface ShaderAsset {
  id: string;
  name: string;
  folderId?: string | null;
  vertex: string;
  fragment: string;
  uniforms: ShaderUniform[];
  compileError: string | null;
}

export interface ModelAssetStats {
  nodes: number;
  meshes: number;
  vertices: number;
  triangles: number;
  materials: number;
  textures: number;
  bones: number;
  skinnedMeshes: number;
  animations: number;
}

export interface ModelAsset {
  id: string;
  name: string;
  folderId?: string | null;
  dataUrl: string;
  fileName: string;
  format?: string;
  dimensions?: [number, number, number];
  stats?: ModelAssetStats;
  animations?: string[];
  scripts?: string[];
  unitScale?: number;
  unitLabel?: string;
  bounds?: { min: [number, number, number]; max: [number, number, number] };
}

export interface ScriptAsset {
  id: string;
  name: string;
  folderId?: string | null;
  code: string;
  compileError: string | null;
}

export interface AudioAsset {
  id: string;
  name: string;
  folderId?: string | null;
  dataUrl: string;
  fileName: string;
}

export interface AssetCollection {
  textures: TextureAsset[];
  materials: MaterialAsset[];
  shaders: ShaderAsset[];
  models: ModelAsset[];
  scripts: ScriptAsset[];
  audio: AudioAsset[];
  folders: AssetFolder[];
}

export type WeatherMode = "clear" | "cloudy" | "rain" | "snow" | "storm";

export interface SkySettings {
  enabled: boolean;
  animeSky: boolean;
  animeRotation: number;
  timeOfDay: number;
  autoCycle: boolean;
  cycleSpeed: number;
  sunIntensity: number;
  moonIntensity: number;
  starIntensity: number;
  ambientIntensity: number;
  zenithColor: string;
  horizonColor: string;
  groundColor: string;
  sunColor: string;
  moonColor: string;
  cloudColor: string;
  cloudShadowColor: string;
  cloudCoverage: number;
  cloudDensity: number;
  cloudSpeed: number;
  cloudScale: number;
  cloudHeight: number;
  cloudThickness: number;
  haze: number;
}

export interface SkyboxSettings {
  enabled: boolean;
  modelAssetId: string | null;
  rotation: number;
  intensity: number;
}

export interface WeatherSettings {
  mode: WeatherMode;
  intensity: number;
  wind: number;
  lightning: boolean;
}

export interface SceneSettings {
  background: string;
  ambientColor: string;
  ambientIntensity: number;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  gridVisible: boolean;
  gridSize: number;
  gridDivisions: number;
  gravity: [number, number, number];
  physicsEnabled: boolean;
  physicsDebug: boolean;
  physicsIterations: number;
  cameraPreview: boolean;
  sky: SkySettings;
  skybox: SkyboxSettings;
  weather: WeatherSettings;
}

export type SceneLoadMode = "single" | "additive";
export type SceneTransitionType = "none" | "fade" | "black";
export type SceneConnectionKind = "load" | "unload" | "transition" | "dependency";

export interface SceneTransition {
  type: SceneTransitionType;
  duration: number;
  color: string;
}

export interface SceneConnection {
  id: string;
  fromSceneId: string;
  toSceneId: string;
  kind: SceneConnectionKind;
  label: string;
}

export interface BoneTransform {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface PosePreset {
  id: string;
  name: string;
  nodeId: string;
  bones: Record<string, BoneTransform>;
}

export interface SceneData {
  id: string;
  name: string;
  workspace: Workspace;
  folderId?: string | null;
  description?: string;
  tags?: string[];
  loadMode?: SceneLoadMode;
  loadOnStart?: boolean;
  order?: number;
  dependencies?: string[];
  connections?: SceneConnection[];
  transition?: SceneTransition;
  nodes: NodeData[];
  clips: AnimationClip[];
  animationTree?: AnimationTree;
  poses?: PosePreset[];
  settings: SceneSettings;
}

export interface SceneManagerIssue {
  level: "error" | "warn";
  sceneId: string;
  message: string;
}

export interface LoadedSceneInstance {
  id: string;
  sceneId: string;
  name: string;
  workspace: Workspace;
}

export interface PluginRecord {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  apiVersion: string;
  enabled: boolean;
  source: string;
  installedAt: number;
}

export interface PluginCommandInfo {
  id: string;
  label: string;
  description: string;
}

export interface PluginView extends PluginRecord {
  active: boolean;
  error: string | null;
  commands: PluginCommandInfo[];
}

export interface RenderSettings {
  toneMapping: "none" | "reinhard" | "aces" | "neutral";
  exposure: number;
  shadowType: "basic" | "pcf" | "vsm";
  pixelRatio: number;
}

export interface ProjectData {
  version: 1;
  name: string;
  activeSceneId: string;
  mainSceneId: string;
  scenes: SceneData[];
  assets: AssetCollection;
  plugins: PluginRecord[];
  render: RenderSettings;
}

export interface TreeNode {
  id: string;
  name: string;
  type: NodeType;
  workspace: Workspace;
  visible: boolean;
  uiKind?: UIKind;
  children: TreeNode[];
}

export interface Selection {
  kind: "node";
  node: NodeData;
  workspace: Workspace;
}

export interface AssetSelection {
  kind: "asset";
  assetKind: AssetKind;
  assetId: string;
}

export type EditorSelection = Selection | AssetSelection;

export interface Stats {
  fps: number;
  cpu: number;
  frame: number;
  triangles: number;
  calls: number;
  geometries: number;
  textures: number;
  bodies: number;
  nodes: number;
}

export interface LogEntry {
  id: number;
  time: string;
  level: "info" | "warn" | "error";
  message: string;
}

export interface PhysicsBodyInfo {
  nodeId: string;
  name: string;
  type: BodyType;
  shape: BodyShape;
}

export interface PhysicsInfo {
  bodies: PhysicsBodyInfo[];
  collisions: number;
}

export interface ScriptNodeHandle {
  id: string;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
  setPosition: (x: number, y: number, z: number) => void;
  setRotation: (x: number, y: number, z: number) => void;
  setScale: (x: number, y: number, z: number) => void;
  translate: (x: number, y: number, z: number) => void;
  setVisible: (visible: boolean) => void;
  lookAt: (x: number, y: number, z: number) => void;
}

export interface ScriptApi {
  node: ScriptNodeHandle;
  input: {
    isDown: (code: string) => boolean;
    justPressed: (code: string) => boolean;
    axis: (negative: string, positive: string) => number;
  };
  scene: {
    find: (name: string) => { id: string; name: string } | null;
    get: (nameOrId: string) => ScriptNodeHandle | null;
    nodeCount: () => number;
    spawn: (primitive: PrimitiveKind, position?: [number, number, number]) => string;
  };
  atmosphere: {
    get timeOfDay(): number;
    setTime: (hours: number) => void;
    setWeather: (mode: WeatherMode, intensity?: number) => void;
    setSky: (patch: Partial<SkySettings>) => void;
    setClouds: (patch: Partial<SkySettings>) => void;
  };
  animation: {
    clips: string[];
    playModel: (clip: string) => boolean;
    stopModel: () => void;
  };
  time: number;
  delta: number;
  log: (message: string) => void;
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface SaveState {
  status: SaveStatus;
  at?: number;
  error?: string;
}

export interface RendererInfo {
  renderer: string;
  vendor: string;
  version: string;
}

export interface EngineCallbacks {
  onReady?: () => void;
  onSaveState?: (state: SaveState) => void;
  onProjectChange?: (project: ProjectData) => void;
  onRenderer?: (info: RendererInfo) => void;
  onTree?: (tree: TreeNode[]) => void;
  onSelection?: (selection: EditorSelection | null) => void;
  onAssets?: (assets: AssetCollection) => void;
  onStats?: (stats: Stats) => void;
  onLog?: (entry: LogEntry) => void;
  onLogsCleared?: () => void;
  onPlay?: (playing: boolean) => void;
  onTransform?: (node: NodeData) => void;
  onZoom?: (zoom: number) => void;
  onClips?: (clips: AnimationClip[]) => void;
  onPhysics?: (info: PhysicsInfo) => void;
  onSceneSettings?: (settings: SceneSettings) => void;
  onRenderSettings?: (settings: RenderSettings) => void;
  onUiEvent?: (nodeId: string, event: string) => void;
}

export const DEFAULT_SKY: SkySettings = {
  enabled: true,
  animeSky: true,
  animeRotation: 0,
  timeOfDay: 10.5,
  autoCycle: true,
  cycleSpeed: 1,
  sunIntensity: 1.35,
  moonIntensity: 0.3,
  starIntensity: 0.85,
  ambientIntensity: 0.38,
  zenithColor: "#1d5cb4",
  horizonColor: "#dff4ff",
  groundColor: "#a8d4ee",
  sunColor: "#fff6cf",
  moonColor: "#c9d9ff",
  cloudColor: "#fffdf4",
  cloudShadowColor: "#9fbce4",
  cloudCoverage: 0.52,
  cloudDensity: 1.35,
  cloudSpeed: 0.35,
  cloudScale: 0.025,
  cloudHeight: 70,
  cloudThickness: 34,
  haze: 0.1,
};

export const DEFAULT_SKYBOX: SkyboxSettings = {
  enabled: false,
  modelAssetId: null,
  rotation: 0,
  intensity: 1,
};

export const DEFAULT_WEATHER: WeatherSettings = {
  mode: "clear",
  intensity: 0.65,
  wind: 0.3,
  lightning: false,
};

export const DEFAULT_BODY: BodyComponent = {
  enabled: false,
  type: "dynamic",
  shape: "box",
  mass: 1,
  friction: 0.6,
  restitution: 0.1,
  gravityScale: 1,
  linearDamping: 0.05,
  angularDamping: 0.1,
  debug: true,
  offsetY: 0,
};

export const DEFAULT_PLAYER: PlayerComponent = {
  enabled: true,
  speed: 5.5,
  sprintMultiplier: 1.7,
  jumpVelocity: 8,
  gravity: 22,
  eyeHeight: 1.6,
  cameraMode: "third",
  cameraDistance: 6,
  cameraHeight: 1.5,
  cameraFov: 62,
  lookSensitivity: 0.0026,
  rotateToMove: true,
};

export const DEFAULT_TERRAIN: TerrainComponent = {
  size: 40,
  segments: 64,
  height: 6,
  roughness: 0.55,
  seed: 1,
};

export const DEFAULT_LIGHT: LightComponent = {
  kind: "directional",
  color: "#fff4e0",
  intensity: 2.4,
  range: 20,
  angle: 0.5,
  penumbra: 0.35,
  decay: 2,
  castShadow: true,
  shadowMapSize: 2048,
  shadowBias: -0.0004,
  shadowNormalBias: 0.04,
  shadowRadius: 2,
};

export const DEFAULT_CAMERA: CameraComponent = {
  projection: "perspective",
  fov: 50,
  near: 0.1,
  far: 1000,
  orthoSize: 12,
  active: false,
};

export const DEFAULT_SPRITE: SpriteComponent = {
  materialId: null,
  width: 1.5,
  height: 1.5,
  flipX: false,
  flipY: false,
  castShadow: false,
  receiveShadow: false,
};

export const DEFAULT_PARTICLES: ParticleComponent = {
  count: 120,
  color: "#8fe4ff",
  size: 0.12,
  speed: 1.2,
  spread: 1.2,
  lifetime: 2.4,
  gravity: 1.6,
};

export const DEFAULT_MATERIAL: Omit<MaterialAsset, "id" | "name"> = {
  kind: "pbr",
  color: "#c9c9d2",
  metalness: 0.05,
  roughness: 0.7,
  emissive: "#000000",
  emissiveIntensity: 0,
  opacity: 1,
  transparent: false,
  wireframe: false,
  side: "front",
  flatShading: false,
  textureId: null,
  shaderId: null,
  normalTextureId: null,
  roughnessTextureId: null,
  metalnessTextureId: null,
  aoTextureId: null,
  emissiveTextureId: null,
  opacityTextureId: null,
  textureScaleX: 1,
  textureScaleY: 1,
  textureOffsetX: 0,
  textureOffsetY: 0,
  normalScale: 1,
  aoIntensity: 1,
  alphaTest: 0,
  depthWrite: true,
  outlineColor: "#090b10",
  outlineWidth: 0.035,
  outlineOpacity: 0.9,
  clearcoat: 0,
  clearcoatRoughness: 0.2,
  sheen: 0,
  sheenColor: "#ffffff",
  sheenRoughness: 0.5,
  transmission: 0,
  thickness: 0.5,
  ior: 1.5,
  attenuationColor: "#ffffff",
  attenuationDistance: 10,
  specularIntensity: 1,
  specularColor: "#ffffff",
  envMapIntensity: 1,
  toonSteps: 4,
  toonRimColor: "#ffffff",
  toonRimStrength: 0.18,
  toonSpecularStrength: 0.12,
};

export const DEFAULT_SCENE_TRANSITION: SceneTransition = {
  type: "fade",
  duration: 0.35,
  color: "#05070c",
};

export const DEFAULT_SHADER_VERTEX = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const DEFAULT_SHADER_FRAGMENT = `uniform float uTime;
uniform vec3 uColor;
uniform sampler2D uTexture;
uniform bool uUseTexture;
varying vec2 vUv;
void main() {
  vec3 col = uColor;
  if (uUseTexture) col *= texture2D(uTexture, vUv).rgb;
  float wave = sin(vUv.y * 12.0 + uTime * 2.0) * 0.04;
  col += wave;
  gl_FragColor = vec4(col, 1.0);
}`;

export const uid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
