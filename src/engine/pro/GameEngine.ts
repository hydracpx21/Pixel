import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { lerpColor, sampleTrack } from "./AnimationPlayer";
import type { PreparedModel } from "./modelImport";
import { InfiniteGrid } from "./infiniteGrid";
import { normalizeAtmosphere, SkyAtmosphere } from "./skySystem";
import { PhysicsSystem } from "./PhysicsSystem";
import { PlayerController, type PlayerInputState } from "./playerController";
import { generateTexture, type GeneratorKind } from "./textures";
import { createUIComponent, UI_RESOURCES } from "./uiResources";
import { createEmptyScene } from "./defaultProject";
import {
  downloadProject,
  listSnapshots as listProjectSnapshots,
  loadSnapshot,
  readFileAsText,
  readProjectFile,
  saveProjectData,
  saveSnapshot,
  type SnapshotMeta,
} from "./persist";
import {
  clone,
  DEFAULT_ANIMATION_TREE,
  DEFAULT_BODY,
  DEFAULT_CAMERA,
  DEFAULT_LIGHT,
  DEFAULT_MATERIAL,
  DEFAULT_PARTICLES,
  DEFAULT_PLAYER,
  DEFAULT_SCENE_TRANSITION,
  DEFAULT_SHADER_FRAGMENT,
  DEFAULT_SHADER_VERTEX,
  DEFAULT_SPRITE,
  DEFAULT_TERRAIN,
  uid,
  type AnimationClip,
  type AnimationTree,
  type AnimationTreeParameter,
  type AnimationTreeParameterType,
  type AnimationTreeState,
  type AnimationTreeTransition,
  type AnimTrack,
  type AssetCollection,
  type AssetFolder,
  type AssetFolderKind,
  type AssetKind,
  type AssetSelection,
  type AudioComponent,
  type BodyComponent,
  type BoneTransform,
  type CameraComponent,
  type EditorSelection,
  type EngineCallbacks,
  type Keyframe as AnimKeyframe,
  type LightComponent,
  type LightKind,
  type LoadedSceneInstance,
  type LogEntry,
  type MaterialAsset,
  type MeshComponent,
  type NodeData,
  type NodeType,
  type ParticleComponent,
  type PhysicsInfo,
  type PlayerComponent,
  type PluginCommandInfo,
  type PluginRecord,
  type PluginView,
  type PosePreset,
  type PrimitiveKind,
  type ProjectData,
  type RenderSettings,
  type SceneConnection,
  type SceneConnectionKind,
  type SceneData,
  type SceneManagerIssue,
  type SceneSettings,
  type SceneTransition,
  type ScriptApi,
  type ScriptAsset,
  type ShaderAsset,
  type SpriteComponent,
  type TerrainBrushConfig,
  type TerrainComponent,
  type Stats,
  type TextureAsset,
  type TrackProperty,
  type TreeNode,
  type UIComponent,
  type UIKind,
  type Workspace,
} from "./types";

export type ToolMode = "select" | "translate" | "rotate" | "scale";

interface NodeRecord {
  data: NodeData;
  object: THREE.Object3D;
  material: THREE.Material | null;
  helper: THREE.Object3D | null;
  audio?: THREE.Audio;
  modelMixer?: THREE.AnimationMixer;
  modelActions?: Map<string, THREE.AnimationAction>;
}

interface AnimationTreeTransitionRuntime {
  fromId: string;
  toId: string;
  elapsed: number;
  duration: number;
  fromTime: number;
  toTime: number;
}

interface AnimationTreeRuntime {
  stateId: string;
  stateTime: number;
  stateFinished: boolean;
  transition: AnimationTreeTransitionRuntime | null;
  params: Record<string, number | boolean>;
}

interface ScriptInstance {
  nodeId: string;
  assetId: string;
  start?: (api: ScriptApi) => void;
  update?: (api: ScriptApi, delta: number) => void;
  api: ScriptApi;
}

interface ParticleState {
  points: THREE.Points;
  positions: Float32Array;
  velocities: Float32Array;
  life: Float32Array;
  count: number;
  source: ParticleComponent;
}

interface PluginCommandRuntime {
  label: string;
  description: string;
  handler: (api: PluginApi) => void;
}

interface PluginModule {
  onLoad?: (api: PluginApi) => void;
  onUnload?: (api: PluginApi) => void;
  onUpdate?: (api: PluginApi, delta: number) => void;
  [key: string]: unknown;
}

interface PluginApi {
  log: (message: string, level?: "info" | "warn" | "error") => void;
  notify: (message: string) => void;
  scene: {
    active: () => { id: string; name: string; workspace: Workspace } | null;
    list: () => Array<{ id: string; name: string; workspace: Workspace; main: boolean }>;
    create: (workspace: Workspace, name?: string) => string;
    setActive: (id: string) => void;
    load: (id: string) => string | null;
    unload: (instanceId: string) => boolean;
    transition: (id: string) => Promise<boolean>;
    main: (id: string) => boolean;
    findNode: (name: string) => NodeData | null;
    nodes: () => NodeData[];
    addPrimitive: (primitive: PrimitiveKind) => string;
    addLight: (kind?: LightKind) => string;
    addCamera: () => string;
    removeNode: (id: string) => boolean;
    selectNode: (id: string | null) => void;
    setMaterial: (nodeId: string, materialId: string | null) => void;
    updateTransform: (id: string, patch: Partial<NodeData["transform"]>) => void;
  };
  material: {
    list: () => Array<{ id: string; name: string; kind: string }>;
    create: (name?: string) => string;
    update: (id: string, patch: Partial<MaterialAsset>) => void;
    apply: (nodeId: string, materialId: string | null) => void;
  };
  commands: {
    register: (label: string, handler: (api: PluginApi) => void, description?: string) => string;
  };
  on: (event: string, handler: (...args: unknown[]) => void) => () => void;
  readonly time: number;
  readonly delta: number;
}

interface PluginRuntime {
  api: PluginApi;
  module: PluginModule;
  commands: Map<string, PluginCommandRuntime>;
  handlers: Map<string, Set<(...args: unknown[]) => void>>;
  error: string | null;
}

interface TextureEntry {
  texture: THREE.Texture;
  signature: string;
}

const DEG = Math.PI / 180;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export class GameEngine {
  readonly canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private project: ProjectData;
  private activeSceneId: string;

  private renderer: THREE.WebGLRenderer;
  private scene3D = new THREE.Scene();
  private scene2D = new THREE.Scene();
  private editor3D: THREE.PerspectiveCamera;
  private editor2D: THREE.OrthographicCamera;
  private controls3D: OrbitControls;
  private controls2D: OrbitControls;
  private transform: TransformControls;
  private transformHelper: THREE.Object3D;
  private editorGizmos = new THREE.Group();
  private editorIconTextures = new Map<string, THREE.Texture>();
  private rootGroup: THREE.Group | null = null;
  private records = new Map<string, NodeRecord>();
  private sceneAmbient: THREE.AmbientLight | null = null;
  private grid3D: InfiniteGrid;
  private referencePlane: THREE.Mesh | null = null;
  private grid2D: THREE.LineSegments;
  private gridViewport = new THREE.Vector2();
  private audioListener: THREE.AudioListener;
  private atmosphere: SkyAtmosphere;
  private atmosphereSaveAt = 0;
  private skyboxScene = new THREE.Scene();
  private skyboxCamera = new THREE.PerspectiveCamera(70, 1, 0.1, 1200);
  private skyboxRoot: THREE.Group | null = null;
  private skyboxAssetId: string | null = null;
  private skyboxRequest = 0;
  private skyboxAmbient = new THREE.HemisphereLight(0xffffff, 0x2a3038, 1.8);
  private skyboxKey = new THREE.DirectionalLight(0xffffff, 1.4);

  private selectedNodeId: string | null = null;
  private selectedAsset: AssetSelection | null = null;
  private tool: ToolMode = "select";
  private space: "world" | "local" = "world";
  private snapEnabled = false;
  private snapStep = 0.5;
  private wireframeOverlay = false;
  private weightPaint: { nodeId: string; boneName: string; mode: "add" | "subtract" | "normalize"; radius: number; strength: number } | null = null;
  private terrainBrush: TerrainBrushConfig | null = null;
  private terrainCursor: THREE.Mesh | null = null;
  private terrainStrokeActive = false;

  private playing = false;
  private paused = false;
  private playTime = 0;
  private physics: PhysicsSystem | null = null;
  private player: PlayerController | null = null;
  private playerNodeId: string | null = null;
  private lookDragging = false;
  private lookLast = { x: 0, y: 0 };
  private scriptInstances: ScriptInstance[] = [];
  private inputs = new Set<string>();
  private pressed = new Set<string>();
  private audioObjects: THREE.Audio[] = [];
  private physicsRebuildTimer: number | undefined;
  private modelCache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();
  private environmentTexture?: THREE.Texture;
  private particleStates = new Map<string, ParticleState>();
  private shaderMaterials = new Set<THREE.ShaderMaterial>();
  private textureCache = new Map<string, TextureEntry>();
  private geometryCache = new Map<string, THREE.BufferGeometry>();
  private toonGradients = new Map<number, THREE.DataTexture>();
  private loadedSceneInstances = new Map<string, { id: string; sceneId: string; name: string; workspace: Workspace; group: THREE.Group; nodeIds: string[] }>();
  private autoLoadedSceneIds = new Set<string>();
  private pluginRuntimes = new Map<string, PluginRuntime>();
  private pluginDelta = 0;
  private transitionOverlay: HTMLDivElement | null = null;
  private transitionToken = 0;

  private history: Array<{ nodes: NodeData[]; clips: AnimationClip[]; assets: AssetCollection }> = [];
  private redoStack: Array<{ nodes: NodeData[]; clips: AnimationClip[]; assets: AssetCollection }> = [];
  private lastEditAt = 0;

  private previewClipId: string | null = null;
  private previewTime = 0;
  private previewPlaying = false;
  private previewTree = false;
  private animationTreeRuntime: AnimationTreeRuntime | null = null;

  private raf = 0;
  private lastFrame = performance.now();
  private lastStats = performance.now();
  private frames = 0;
  private elapsed = 0;
  private cpu = 0;
  private logs: LogEntry[] = [];
  private logId = 1;
  private saveTimer: number | undefined;
  private lastSnapshotAt = 0;
  private disposed = false;
  private pointerDown = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver;
  private onKeyDown: (event: KeyboardEvent) => void;
  private onKeyUp: (event: KeyboardEvent) => void;
  private onWindowResize: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    project: ProjectData,
    private storageKey = "current",
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.project = project;
    this.normalizeProject();
    this.activeSceneId = project.activeSceneId;

    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !coarsePointer,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = true;
    this.applyRenderSettings(project.render);
    try {
      const gl = this.renderer.getContext();
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      const info = {
        renderer: String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
        vendor: String(gl.getParameter(debug ? debug.UNMASKED_VENDOR_WEBGL : gl.VENDOR)),
        version: String(gl.getParameter(gl.VERSION)),
      };
      requestAnimationFrame(() => this.callbacks.onRenderer?.(info));
    } catch {
      /* renderer info unavailable */
    }

    this.editor3D = new THREE.PerspectiveCamera(48, 1, 0.05, 30000);
    this.editor3D.position.set(5.5, 9, 30);
    this.editor3D.lookAt(5.5, 3.5, -4);
    this.editor2D = new THREE.OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 200);
    this.editor2D.position.set(0, 0, 20);
    this.editor2D.lookAt(0, 0, 0);

    this.controls3D = new OrbitControls(this.editor3D, canvas);
    this.controls3D.target.set(5.5, 4, 0);
    this.controls3D.enableDamping = true;
    this.controls3D.dampingFactor = 0.08;
    this.controls3D.minDistance = 0.05;
    this.controls3D.maxDistance = 30000;
    this.controls3D.enabled = true;

    this.controls2D = new OrbitControls(this.editor2D, canvas);
    this.controls2D.target.set(0, 0, 0);
    this.controls2D.enableRotate = false;
    this.controls2D.screenSpacePanning = true;
    this.controls2D.enableDamping = true;
    this.controls2D.dampingFactor = 0.08;
    this.controls2D.minZoom = 0.15;
    this.controls2D.maxZoom = 8;
    this.controls2D.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls2D.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    this.controls2D.enabled = false;

    this.transform = new TransformControls(this.editor3D, canvas);
    this.transform.setSize(0.85);
    this.transformHelper = this.transform.getHelper();
    this.transform.addEventListener("dragging-changed", (event: { value: unknown }) => {
      const dragging = Boolean(event.value);
      this.controls3D.enabled = !dragging && this.getWorkspace() === "3d";
      this.controls2D.enabled = !dragging && this.getWorkspace() === "2d";
      if (dragging) this.pushHistory();
    });
    this.transform.addEventListener("objectChange", () => this.syncSelectedTransform());
    this.transform.addEventListener("mouseUp", () => this.queueSave());

    this.grid3D = new InfiniteGrid();
    this.scene3D.add(this.grid3D.mesh);

    const reference = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x3b414b, roughness: 1, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    reference.rotation.x = -Math.PI / 2;
    reference.position.y = -0.02;
    reference.name = "PlanoDeReferencia";
    reference.userData.editorHelper = true;
    reference.renderOrder = -1;
    reference.visible = false;
    this.scene3D.add(reference);
    this.referencePlane = reference;

    this.grid2D = this.create2DGrid(24, 24);
    this.grid2D.position.z = -25;
    this.scene2D.add(this.grid2D);
    this.editorGizmos.name = "EditorGizmos";
    this.scene.add(this.editorGizmos);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.environmentTexture = pmrem.fromScene(room, 0.04).texture;
      this.scene3D.environment = this.environmentTexture;
      this.scene3D.environmentIntensity = 0.55;
      pmrem.dispose();
    } catch {
      /* environment generation unavailable on this GPU */
    }

    this.audioListener = new THREE.AudioListener();
    this.scene3D.add(this.audioListener);
    this.atmosphere = new SkyAtmosphere(this.scene3D);

    this.skyboxScene.name = "Skybox";
    this.skyboxKey.position.set(1, 1, 1);
    this.skyboxScene.add(this.skyboxAmbient, this.skyboxKey);

    this.onKeyDown = (event) => this.handleKeyDown(event);
    this.onKeyUp = (event) => this.inputs.delete(event.code);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.onWindowResize = () => this.resize();
    window.addEventListener("resize", this.onWindowResize);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);

    this.setActiveScene(this.activeSceneId, true);
    this.activateEnabledPlugins();
    this.bindPointerEvents();
    this.resize();
    this.startLoop();
    requestAnimationFrame(() => this.callbacks.onReady?.());
  }

  // ---------------------------------------------------------------- setup

  private normalizeProject(): void {
    if (!Array.isArray(this.project.assets.folders)) this.project.assets.folders = [];
    if (!Array.isArray(this.project.plugins)) this.project.plugins = [];
    if (!this.project.mainSceneId || !this.project.scenes.some((scene) => scene.id === this.project.mainSceneId)) {
      this.project.mainSceneId = this.project.activeSceneId || this.project.scenes[0]?.id || "";
    }
    this.project.scenes.forEach((scene, index) => {
      if (scene.folderId === undefined) scene.folderId = null;
      if (scene.description === undefined) scene.description = "";
      if (!Array.isArray(scene.tags)) scene.tags = [];
      if (scene.loadMode !== "additive") scene.loadMode = "single";
      if (scene.loadOnStart === undefined) scene.loadOnStart = false;
      if (scene.order === undefined) scene.order = index;
      if (!Array.isArray(scene.dependencies)) scene.dependencies = [];
      if (!Array.isArray(scene.connections)) scene.connections = [];
      if (!scene.transition) scene.transition = { ...DEFAULT_SCENE_TRANSITION };
      for (const clip of scene.clips) {
        if (clip.folderId === undefined) clip.folderId = null;
        if (!clip.fps) clip.fps = 24;
      }
    });
    for (const material of this.project.assets.materials) {
      for (const [key, value] of Object.entries(DEFAULT_MATERIAL)) {
        if ((material as unknown as Record<string, unknown>)[key] === undefined) {
          (material as unknown as Record<string, unknown>)[key] = clone(value);
        }
      }
    }
  }

  private createGradientMap(steps = 4): THREE.DataTexture {
    const count = Math.max(2, Math.min(8, Math.round(steps)));
    const cached = this.toonGradients.get(count);
    if (cached) return cached;
    const data = new Uint8Array(count);
    for (let i = 0; i < count; i += 1) {
      data[i] = Math.round(255 * Math.pow(i / (count - 1), 0.82));
    }
    const texture = new THREE.DataTexture(data, count, 1, THREE.RedFormat);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    this.toonGradients.set(count, texture);
    return texture;
  }

  private create2DGrid(size: number, divisions: number): THREE.LineSegments {
    const half = size / 2;
    const step = size / Math.max(1, divisions);
    const points: number[] = [];
    for (let i = 0; i <= divisions; i += 1) {
      const pos = -half + i * step;
      points.push(-half, pos, 0, half, pos, 0);
      points.push(pos, -half, 0, pos, half, 0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    const material = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.09 });
    return new THREE.LineSegments(geometry, material);
  }

  private applyRenderSettings(settings: RenderSettings): void {
    const toneMapping =
      settings.toneMapping === "aces"
        ? THREE.ACESFilmicToneMapping
        : settings.toneMapping === "reinhard"
          ? THREE.ReinhardToneMapping
          : settings.toneMapping === "neutral"
            ? THREE.NeutralToneMapping
            : THREE.NoToneMapping;
    this.renderer.toneMapping = toneMapping;
    this.renderer.toneMappingExposure = settings.exposure;
    this.renderer.shadowMap.type = this.shadowType(settings.shadowType);
    const deviceRatio = window.devicePixelRatio || 1;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.renderer.setPixelRatio(Math.min(deviceRatio, Math.max(0.5, settings.pixelRatio), coarse ? 1.5 : 2));
  }

  private shadowType(type: RenderSettings["shadowType"]): THREE.ShadowMapType {
    if (type === "basic") return THREE.BasicShadowMap;
    if (type === "vsm") return THREE.VSMShadowMap;
    return THREE.PCFShadowMap;
  }

  private get activeScene(): SceneData {
    return (
      this.project.scenes.find((scene) => scene.id === this.activeSceneId) ??
      this.project.scenes[0]
    );
  }

  private get scene(): THREE.Scene {
    return this.getWorkspace() === "2d" ? this.scene2D : this.scene3D;
  }

  private get editorCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.getWorkspace() === "2d" ? this.editor2D : this.editor3D;
  }

  private setActiveScene(id: string, initial = false): void {
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene) return;
    if (this.playing) this.stop();
    this.activeSceneId = scene.id;
    this.project.activeSceneId = scene.id;
    this.selectedNodeId = null;
    this.selectedAsset = null;
    this.history = [];
    this.redoStack = [];
    this.previewClipId = scene.clips[0]?.id ?? null;
    this.previewTime = 0;
    this.previewPlaying = false;

    this.scene3D.remove(this.transformHelper);
    this.scene2D.remove(this.transformHelper);
    this.scene.add(this.transformHelper);
    this.scene3D.remove(this.editorGizmos);
    this.scene2D.remove(this.editorGizmos);
    this.scene.add(this.editorGizmos);

    const workspace = scene.workspace;
    this.controls3D.enabled = workspace === "3d";
    this.controls2D.enabled = workspace === "2d";
    this.transform.camera = workspace === "2d" ? this.editor2D : this.editor3D;
    this.applyToolAxes();

    this.buildScene();
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onAssets?.(this.getAssets());
    this.callbacks.onClips?.(clone(scene.clips));
    this.callbacks.onSceneSettings?.(clone(scene.settings));
    this.callbacks.onRenderSettings?.(clone(this.project.render));
    this.callbacks.onSelection?.(null);
    this.callbacks.onPlay?.(false);
    this.resize();
    if (!initial) {
      this.log(`Cena ativa: ${scene.name}`, "info");
      this.queueSave();
    }
    this.emitPluginEvent("sceneChanged", scene.id);
  }

  private buildScene(): void {
    const scene = this.scene;
    if (this.rootGroup) {
      this.rootGroup.parent?.remove(this.rootGroup);
      this.disposeObjectTree(this.rootGroup);
      this.rootGroup = null;
    }
    this.records.forEach((record) => {
      this.removeHelper(record);
      record.modelMixer?.stopAllAction();
      record.modelMixer?.uncacheRoot(record.object);
    });
    this.records.clear();
    this.particleStates.clear();
    this.shaderMaterials.clear();
    if (this.sceneAmbient) {
      this.sceneAmbient.parent?.remove(this.sceneAmbient);
      this.sceneAmbient = null;
    }

    const settings = this.activeScene.settings;
    normalizeAtmosphere(settings);
    this.applyAtmosphereScene(scene, settings);
    this.syncSkybox();

    this.sceneAmbient = new THREE.AmbientLight(settings.ambientColor, settings.ambientIntensity);
    scene.add(this.sceneAmbient);

    const root = new THREE.Group();
    root.name = this.activeScene.name;
    this.rootGroup = root;
    scene.add(root);

    const nodes = this.activeScene.nodes;
    const rootData = nodes.find((node) => node.type === "root");
    if (rootData) {
      this.records.set(rootData.id, {
        data: rootData,
        object: root,
        material: null,
        helper: null,
      });
      root.userData.nodeId = rootData.id;
      root.visible = rootData.visible;
    }

    for (const data of nodes) {
      if (data.type === "root") continue;
      const record = this.createRecord(data);
      this.records.set(data.id, record);
      const parentId = data.parentId && this.records.has(data.parentId) ? data.parentId : rootData?.id;
      const parentObject = parentId ? this.records.get(parentId)?.object : root;
      (parentObject ?? root).add(record.object);
      record.object.userData.nodeId = data.id;
      this.applyNodeTransform(record.object, data);
      record.object.visible = data.visible;
    }

    this.grid3D.mesh.visible = settings.gridVisible && this.getWorkspace() === "3d";
    this.grid2D.visible = settings.gridVisible && this.getWorkspace() === "2d";
    this.syncReferencePlane();
    this.grid2D.parent?.remove(this.grid2D);
    this.scene.add(this.grid2D);
    this.scene.add(this.audioListener);
    this.rebuild2DGrid(settings.gridSize, settings.gridDivisions);

    this.updateCameraProjections();
    if (this.wireframeOverlay) this.applyWireframeOverlay();
    const active = this.getActiveCameraNode();
    if (!this.playing && this.activeScene.settings.cameraPreview && active) {
      this.log("Prévia da câmera ativa", "info");
    }
    if (this.selectedNodeId && this.records.has(this.selectedNodeId)) {
      this.selectNode(this.selectedNodeId, false);
    }
  }

  private createRecord(data: NodeData): NodeRecord {
    const record: NodeRecord = { data, object: new THREE.Group(), material: null, helper: null };
    if (data.type === "group" || data.type === "folder" || data.type === "ui") {
      record.object = new THREE.Group();
      record.object.name = data.name;
    } else if (data.type === "mesh") {
      record.object = this.createMesh(data, record);
    } else if (data.type === "sprite") {
      record.object = this.createSprite(data, record);
    } else if (data.type === "light") {
      record.object = this.createLight(data);
    } else if (data.type === "camera") {
      record.object = this.createCamera(data);
    } else if (data.type === "audio") {
      record.object = new THREE.Group();
      record.object.name = data.name;
    } else if (data.type === "particles") {
      record.object = this.createParticles(data);
    }
    record.object.name = data.name;
    return record;
  }

  private createMesh(data: NodeData, record: NodeRecord): THREE.Object3D {
    const component = data.mesh;
    if (!component) return new THREE.Mesh();
    const material = this.buildMaterial(component.materialId);
    record.material = material;
    if (component.primitive === "model") {
      const group = new THREE.Group();
      if (component.modelAssetId) {
        this.loadModel(data.id, group, component.modelAssetId);
      } else {
        this.log(`Modelo não definido em ${data.name}`, "warn");
      }
      return group;
    }
    if (component.primitive === "terrain") {
      const terrain = data.terrain ?? DEFAULT_TERRAIN;
      const mesh = new THREE.Mesh(this.terrainGeometry(terrain), material);
      mesh.castShadow = component.castShadow;
      mesh.receiveShadow = component.receiveShadow;
      return mesh;
    }
    const geometry = this.geometryFor(component.primitive);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = component.castShadow;
    mesh.receiveShadow = component.receiveShadow;
    if (component.primitive !== "plane" && !material.transparent && !(material instanceof THREE.ShaderMaterial)) {
      this.addOutline(mesh, geometry, this.getMaterialAsset(component.materialId));
    }
    return mesh;
  }

  private addOutline(mesh: THREE.Mesh, geometry: THREE.BufferGeometry, asset: MaterialAsset | null): void {
    const width = asset?.outlineWidth ?? 0.035;
    if (width <= 0) return;
    const material = new THREE.MeshBasicMaterial({
      color: asset?.outlineColor ?? "#090b10",
      side: THREE.BackSide,
      transparent: (asset?.outlineOpacity ?? 0.9) < 1,
      opacity: asset?.outlineOpacity ?? 0.9,
    });
    const outline = new THREE.Mesh(geometry, material);
    outline.scale.setScalar(1 + Math.max(0, width));
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.userData.outline = true;
    mesh.add(outline);
  }

  private createSprite(data: NodeData, record: NodeRecord): THREE.Object3D {
    const component = data.sprite;
    if (!component) return new THREE.Group();
    const material = this.buildMaterial(component.materialId, true);
    record.material = material;
    const mesh = new THREE.Mesh(this.geometryFor("plane"), material);
    mesh.scale.set(component.width, component.height, 1);
    mesh.castShadow = component.castShadow;
    mesh.receiveShadow = component.receiveShadow;
    if (component.flipX || component.flipY) this.applyFlip(mesh, component);
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }

  private createLight(data: NodeData): THREE.Object3D {
    const component = data.light;
    if (!component) return new THREE.Group();
    const color = new THREE.Color(component.color);
    if (component.kind === "ambient") return new THREE.AmbientLight(color, component.intensity);
    if (component.kind === "point") {
      const light = new THREE.PointLight(color, component.intensity, component.range, component.decay);
      light.castShadow = component.castShadow;
      this.applyShadowSettings(light, component);
      return light;
    }
    if (component.kind === "spot") {
      const light = new THREE.SpotLight(
        color,
        component.intensity,
        component.range,
        component.angle,
        component.penumbra,
        component.decay,
      );
      light.castShadow = component.castShadow;
      this.applyShadowSettings(light, component);
      const target = new THREE.Object3D();
      target.position.set(0, 0, 0);
      this.rootGroup?.add(target);
      light.target = target;
      return light;
    }
    const light = new THREE.DirectionalLight(color, component.intensity);
    light.castShadow = component.castShadow;
    this.applyShadowSettings(light, component);
    const target = new THREE.Object3D();
    target.position.set(0, 0, 0);
    this.rootGroup?.add(target);
    light.target = target;
    return light;
  }

  private applyShadowSettings(light: THREE.Light, component: LightComponent): void {
    const shadow = (light as THREE.DirectionalLight).shadow;
    if (!shadow) return;
    const size = Math.min(4096, Math.max(512, Math.round(component.shadowMapSize)));
    shadow.mapSize.set(size, size);
    shadow.bias = component.shadowBias;
    shadow.normalBias = Math.max(0.005, component.shadowNormalBias);
    shadow.radius = Math.max(0, component.shadowRadius);
    if (light instanceof THREE.DirectionalLight) {
      const camera = shadow.camera;
      const extent = Math.min(300, Math.max(8, component.range * 1.8));
      camera.left = -extent;
      camera.right = extent;
      camera.top = extent;
      camera.bottom = -extent;
      camera.near = 0.2;
      camera.far = Math.max(20, extent * 3 + 20);
      camera.updateProjectionMatrix();
    }
    if (light instanceof THREE.SpotLight) {
      shadow.camera.near = 0.2;
      shadow.camera.far = Math.max(5, component.range * 2);
      shadow.camera.updateProjectionMatrix();
    }
  }

  private createCamera(data: NodeData): THREE.Object3D {
    const component = data.camera ?? DEFAULT_CAMERA;
    if (component.projection === "orthographic") {
      const camera = new THREE.OrthographicCamera(
        -component.orthoSize,
        component.orthoSize,
        component.orthoSize,
        -component.orthoSize,
        component.near,
        component.far,
      );
      camera.userData.cameraComponent = true;
      this.updateOrthoCamera(camera, component);
      return camera;
    }
    return new THREE.PerspectiveCamera(
      component.fov,
      1,
      Math.max(0.01, component.near),
      Math.max(1, component.far),
    );
  }

  private createParticles(data: NodeData): THREE.Object3D {
    const component = data.particles ?? DEFAULT_PARTICLES;
    const count = Math.max(1, Math.floor(component.count));
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const life = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * component.spread;
      positions[i * 3 + 1] = (Math.random() - 0.5) * component.spread;
      positions[i * 3 + 2] = (Math.random() - 0.5) * component.spread;
      velocities[i * 3] = (Math.random() - 0.5) * component.speed;
      velocities[i * 3 + 1] = Math.random() * component.speed;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * component.speed;
      life[i] = Math.random() * component.lifetime;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: component.color,
      size: component.size,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.particleStates.set(data.id, {
      points,
      positions,
      velocities,
      life,
      count,
      source: component,
    });
    return points;
  }

  private geometryFor(primitive: PrimitiveKind): THREE.BufferGeometry {
    const key = primitive as string;
    const cached = this.geometryCache.get(key);
    if (cached) return cached;
    let geometry: THREE.BufferGeometry;
    switch (primitive) {
      case "sphere":
        geometry = new THREE.SphereGeometry(1, 24, 18);
        break;
      case "plane":
        geometry = new THREE.PlaneGeometry(1, 1);
        break;
      case "cylinder":
        geometry = new THREE.CylinderGeometry(1, 1, 1, 24);
        break;
      case "cone":
        geometry = new THREE.ConeGeometry(1, 1, 24);
        break;
      case "torus":
        geometry = new THREE.TorusGeometry(0.5, 0.18, 12, 36);
        break;
      case "capsule":
        geometry = new THREE.CapsuleGeometry(0.5, 1, 8, 16);
        break;
      case "octahedron":
        geometry = new THREE.OctahedronGeometry(1, 0);
        break;
      default:
        geometry = new THREE.BoxGeometry(1, 1, 1);
    }
    this.geometryCache.set(key, geometry);
    return geometry;
  }

  private getMaterialAsset(id: string | null): MaterialAsset | null {
    if (!id) return null;
    return this.project.assets.materials.find((material) => material.id === id) ?? null;
  }

  private buildMaterial(id: string | null, doubleSide = false): THREE.Material {
    const asset = this.getMaterialAsset(id);
    if (!asset) {
      const fallback = new THREE.MeshStandardMaterial({ color: "#b8b8c4", roughness: 0.8 });
      fallback.userData.materialId = id;
      return fallback;
    }
    const texture = this.getMaterialTexture(asset, asset.textureId, "srgb");
    const side =
      asset.side === "double" || doubleSide
        ? THREE.DoubleSide
        : asset.side === "back"
          ? THREE.BackSide
          : THREE.FrontSide;
    const common = {
      color: new THREE.Color(asset.color),
      transparent: asset.transparent || asset.opacity < 1,
      opacity: asset.opacity,
      wireframe: asset.wireframe,
      side,
      map: texture,
      flatShading: asset.flatShading,
      alphaTest: asset.alphaTest ?? 0,
      depthWrite: asset.depthWrite ?? true,
    };

    let material: THREE.Material;
    if (asset.kind === "shader" && asset.shaderId) {
      const shader = this.project.assets.shaders.find((item) => item.id === asset.shaderId);
      material = shader ? this.buildShaderMaterial(shader, texture) : new THREE.MeshBasicMaterial(common);
    } else if (asset.kind === "unlit") {
      material = new THREE.MeshBasicMaterial(common);
    } else if (asset.kind === "toon") {
      const toon = new THREE.MeshToonMaterial({
        ...common,
        gradientMap: this.createGradientMap(asset.toonSteps ?? 4),
        emissive: new THREE.Color(asset.emissive),
        emissiveIntensity: asset.emissiveIntensity,
        normalMap: this.getMaterialTexture(asset, asset.normalTextureId, "linear"),
        normalScale: new THREE.Vector2(asset.normalScale ?? 1, asset.normalScale ?? 1),
        aoMap: this.getMaterialTexture(asset, asset.aoTextureId, "linear"),
        aoMapIntensity: asset.aoIntensity ?? 1,
        emissiveMap: this.getMaterialTexture(asset, asset.emissiveTextureId, "srgb"),
        alphaMap: this.getMaterialTexture(asset, asset.opacityTextureId, "linear"),
      });
      const rimColor = new THREE.Color(asset.toonRimColor ?? "#ffffff");
      const rimStrength = asset.toonRimStrength ?? 0;
      const specularStrength = asset.toonSpecularStrength ?? 0;
      toon.onBeforeCompile = (shader) => {
        shader.uniforms.uRimColor = { value: rimColor };
        shader.uniforms.uRimStrength = { value: rimStrength };
        shader.uniforms.uToonSpecularStrength = { value: specularStrength };
        shader.fragmentShader = `uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uToonSpecularStrength;\n${shader.fragmentShader}`;
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float rimFacing = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
           outgoingLight += uRimColor * pow(rimFacing, 2.2) * uRimStrength;
           outgoingLight += uRimColor * pow(rimFacing, 8.0) * uToonSpecularStrength;
           #include <opaque_fragment>`,
        );
      };
      toon.customProgramCacheKey = () => `toon-${asset.toonSteps ?? 4}-${rimStrength}-${specularStrength}`;
      material = toon;
    } else {
      const physical = new THREE.MeshPhysicalMaterial({
        ...common,
        metalness: asset.metalness,
        roughness: asset.roughness,
        emissive: new THREE.Color(asset.emissive),
        emissiveIntensity: asset.emissiveIntensity,
        normalMap: this.getMaterialTexture(asset, asset.normalTextureId, "linear"),
        normalScale: new THREE.Vector2(asset.normalScale ?? 1, asset.normalScale ?? 1),
        roughnessMap: this.getMaterialTexture(asset, asset.roughnessTextureId, "linear"),
        metalnessMap: this.getMaterialTexture(asset, asset.metalnessTextureId, "linear"),
        aoMap: this.getMaterialTexture(asset, asset.aoTextureId, "linear"),
        aoMapIntensity: asset.aoIntensity ?? 1,
        emissiveMap: this.getMaterialTexture(asset, asset.emissiveTextureId, "srgb"),
        alphaMap: this.getMaterialTexture(asset, asset.opacityTextureId, "linear"),
        clearcoat: asset.clearcoat ?? 0,
        clearcoatRoughness: asset.clearcoatRoughness ?? 0.2,
        sheen: asset.sheen ?? 0,
        sheenColor: new THREE.Color(asset.sheenColor ?? "#ffffff"),
        sheenRoughness: asset.sheenRoughness ?? 0.5,
        transmission: asset.transmission ?? 0,
        thickness: asset.thickness ?? 0.5,
        ior: asset.ior ?? 1.5,
        attenuationColor: new THREE.Color(asset.attenuationColor ?? "#ffffff"),
        attenuationDistance: asset.attenuationDistance ?? 10,
        specularIntensity: asset.specularIntensity ?? 1,
        specularColor: new THREE.Color(asset.specularColor ?? "#ffffff"),
        envMapIntensity: asset.envMapIntensity ?? 1,
      });
      physical.userData.pbr = true;
      material = physical;
    }
    material.userData.materialId = asset.id;
    material.userData.outlineWidth = asset.outlineWidth ?? 0;
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) value.anisotropy = anisotropy;
    }
    return material;
  }

  private buildShaderMaterial(shader: ShaderAsset, texture: THREE.Texture | null): THREE.ShaderMaterial {
    const uniforms: Record<string, THREE.IUniform> = {};
    for (const uniform of shader.uniforms) {
      if (uniform.type === "color") uniforms[uniform.name] = { value: new THREE.Color(String(uniform.value)) };
      else if (uniform.type === "texture") {
        const asset = this.project.assets.textures.find((item) => item.id === uniform.value);
        uniforms[uniform.name] = { value: asset ? this.getTexture(asset.id) : texture };
      } else uniforms[uniform.name] = { value: Number(uniform.value) };
    }
    if (!uniforms.uTime) uniforms.uTime = { value: 0 };
    const material = new THREE.ShaderMaterial({
      vertexShader: shader.vertex,
      fragmentShader: shader.fragment,
      uniforms,
      transparent: true,
      side: THREE.DoubleSide,
    });
    material.userData.shaderId = shader.id;
    this.shaderMaterials.add(material);
    return material;
  }

  private getTexture(id: string, colorSpace: "srgb" | "linear" = "srgb"): THREE.Texture | null {
    const asset = this.project.assets.textures.find((item) => item.id === id);
    if (!asset) return null;
    const cacheKey = `${id}:${colorSpace}`;
    const signature = `${asset.dataUrl.length}:${asset.wrap}:${asset.filter}:${asset.repeatX}:${asset.repeatY}:${colorSpace}`;
    const cached = this.textureCache.get(cacheKey);
    if (cached && cached.signature === signature) return cached.texture;
    if (cached) cached.texture.dispose();
    const texture = new THREE.TextureLoader().load(
      asset.dataUrl,
      () => undefined,
      undefined,
      () => this.log(`Falha ao carregar textura ${asset.name}`, "error"),
    );
    texture.colorSpace = colorSpace === "srgb" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS =
      asset.wrap === "repeat"
        ? THREE.RepeatWrapping
        : asset.wrap === "mirror"
          ? THREE.MirroredRepeatWrapping
          : THREE.ClampToEdgeWrapping;
    texture.wrapT = texture.wrapS;
    texture.repeat.set(asset.repeatX, asset.repeatY);
    texture.magFilter = asset.filter === "nearest" ? THREE.NearestFilter : THREE.LinearFilter;
    texture.minFilter = asset.filter === "nearest" ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
    texture.channel = 0;
    this.textureCache.set(cacheKey, { texture, signature });
    return texture;
  }

  private getMaterialTexture(asset: MaterialAsset, id: string | null | undefined, colorSpace: "srgb" | "linear"): THREE.Texture | null {
    if (!id) return null;
    const base = this.getTexture(id, colorSpace);
    if (!base) return null;
    const scaleX = asset.textureScaleX ?? 1;
    const scaleY = asset.textureScaleY ?? 1;
    const offsetX = asset.textureOffsetX ?? 0;
    const offsetY = asset.textureOffsetY ?? 0;
    if (scaleX === 1 && scaleY === 1 && offsetX === 0 && offsetY === 0) return base;
    const texture = base.clone();
    texture.repeat.set(base.repeat.x * scaleX, base.repeat.y * scaleY);
    texture.offset.set(base.offset.x + offsetX, base.offset.y + offsetY);
    texture.needsUpdate = true;
    return texture;
  }

  private applyFlip(mesh: THREE.Mesh, sprite: SpriteComponent): void {
    const material = mesh.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
    if (!material.map) return;
    const map = material.map.clone();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(sprite.flipX ? -1 : 1, sprite.flipY ? -1 : 1);
    map.offset.set(sprite.flipX ? 1 : 0, sprite.flipY ? 1 : 0);
    material.map = map;
  }

  private loadModelAsset(asset: { id: string; dataUrl: string }): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
    const cached = this.modelCache.get(asset.id);
    if (cached) return cached;
    const request = new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
      new GLTFLoader().load(asset.dataUrl, (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations }), undefined, reject);
    }).catch((error) => {
      this.modelCache.delete(asset.id);
      throw error;
    });
    this.modelCache.set(asset.id, request);
    return request;
  }

  private prepareModelMaterials(root: THREE.Object3D): void {
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) {
          if (!(value instanceof THREE.Texture)) continue;
          value.anisotropy = anisotropy;
          if (value === (material as THREE.MeshStandardMaterial).map) value.colorSpace = THREE.SRGBColorSpace;
          if (value === (material as THREE.MeshStandardMaterial).emissiveMap) value.colorSpace = THREE.SRGBColorSpace;
        }
        material.needsUpdate = true;
      }
    });
  }

  private loadModel(nodeId: string, target: THREE.Group, assetId: string): void {
    const asset = this.project.assets.models.find((item) => item.id === assetId);
    if (!asset) return;
    this.loadModelAsset(asset).then((gltf) => {
      const record = this.records.get(nodeId);
      if (!record || record.object !== target) return;
      const root = cloneSkeleton(gltf.scene) as THREE.Group;
      const holder = new THREE.Group();
      holder.name = root.name || "Model";
      holder.add(root);
      this.markModelParts(root);
      root.traverse((child) => {
        child.userData.nodeId = nodeId;
      });
      this.prepareModelMaterials(root);
      target.clear();
      target.add(holder);
      const baseMaterial = record.data.mesh?.materialId ? record.material : null;
      if (baseMaterial) {
        root.traverse((child) => {
          if (child instanceof THREE.Mesh) child.material = baseMaterial;
        });
      }
      this.applyModelPartTextures(root, record.data.mesh?.partTextures);

      record.modelMixer?.stopAllAction();
      record.modelMixer?.uncacheRoot(root);
      record.modelMixer = undefined;
      record.modelActions = undefined;
      this.schedulePhysicsRebuild();
      if (gltf.animations.length > 0) {
        const mixer = new THREE.AnimationMixer(root);
        const actions = new Map<string, THREE.AnimationAction>();
        gltf.animations.forEach((clip) => actions.set(clip.name, mixer.clipAction(clip)));
        record.modelMixer = mixer;
        record.modelActions = actions;
        const wanted = record.data.mesh?.modelClip;
        const clipName = wanted && actions.has(wanted) ? wanted : gltf.animations[0]?.name;
        if (clipName) {
          record.data.mesh && (record.data.mesh.modelClip = clipName);
          actions.get(clipName)?.reset().play();
        }
      }
      if (record.data.mesh?.autoRig && this.getModelBones(nodeId).length === 0) {
        this.createHumanoidRig(nodeId);
      }
      const storedPose = record.data.bonePose;
      if (storedPose) {
        Object.entries(storedPose).forEach(([boneName, transform]) => {
          const bone = this.findBone(nodeId, boneName);
          if (!bone) return;
          bone.position.set(...transform.position);
          bone.rotation.set(transform.rotation[0] * DEG, transform.rotation[1] * DEG, transform.rotation[2] * DEG);
          bone.scale.set(...transform.scale);
        });
        root.updateMatrixWorld(true);
      }
      this.callbacks.onSelection?.(this.getSelection());
      this.callbacks.onTree?.(this.getTree());
      if (this.selectedNodeId === nodeId) this.frameSelected();
      this.queueSave();
    }).catch(() => this.log(`Falha ao carregar modelo ${asset.name}`, "error"));
  }

  setModelClip(nodeId: string, clipName: string | null): void {
    const record = this.records.get(nodeId);
    const data = this.activeScene.nodes.find((node) => node.id === nodeId);
    if (!record || !data?.mesh) return;
    data.mesh.modelClip = clipName;
    record.modelMixer?.stopAllAction();
    if (!clipName) {
      this.callbacks.onSelection?.(this.getSelection());
      this.queueSave();
      return;
    }
    const action = record.modelActions?.get(clipName);
    if (action) {
      action.reset().play();
      this.log(`Animação do modelo: ${clipName}`, "info");
    }
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  private applyNodeTransform(object: THREE.Object3D, data: NodeData): void {
    object.position.fromArray(data.transform.position);
    object.rotation.set(
      data.transform.rotation[0] * DEG,
      data.transform.rotation[1] * DEG,
      data.transform.rotation[2] * DEG,
    );
    object.scale.fromArray(data.transform.scale);
  }

  private syncSelectedTransform(): void {
    if (!this.selectedNodeId) return;
    const record = this.records.get(this.selectedNodeId);
    if (!record) return;
    const data = record.data;
    data.transform.position = [
      Number(record.object.position.x.toFixed(4)),
      Number(record.object.position.y.toFixed(4)),
      Number(record.object.position.z.toFixed(4)),
    ];
    data.transform.rotation = [
      Number((record.object.rotation.x / DEG).toFixed(2)),
      Number((record.object.rotation.y / DEG).toFixed(2)),
      Number((record.object.rotation.z / DEG).toFixed(2)),
    ];
    data.transform.scale = [
      Number(record.object.scale.x.toFixed(4)),
      Number(record.object.scale.y.toFixed(4)),
      Number(record.object.scale.z.toFixed(4)),
    ];
    this.callbacks.onTransform?.(clone(data));
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.Line) {
        const material = child.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
    });
    root.clear();
  }

  // ------------------------------------------------------------ loop/render

  private startLoop(): void {
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const delta = clamp((now - this.lastFrame) / 1000, 0, 0.1);
      this.lastFrame = now;
      this.elapsed += delta;
      const started = performance.now();

      if (this.getWorkspace() === "3d") this.controls3D.update();
      else this.controls2D.update();

      if (this.playing && !this.paused) {
        this.playTime += delta;
        this.stepAnimationTree(delta);
        this.updateAnimations();
        this.updateModelAnimations(delta);
        this.updatePlayerController(delta);
        this.updateScripts(delta);
        this.physics?.step(delta);
        this.updateParticles(delta);
        this.updatePlugins(delta);
      } else if (this.previewTree) {
        this.stepAnimationTree(delta);
      } else if (this.previewClipId && this.previewPlaying) {
        const clip = this.activeScene.clips.find((item) => item.id === this.previewClipId);
        if (clip) {
          this.previewTime += delta;
          if (this.previewTime > clip.duration) {
            this.previewTime = clip.loop ? this.previewTime % Math.max(0.001, clip.duration) : clip.duration;
            if (!clip.loop) this.previewPlaying = false;
          }
          this.applyClip(clip, this.previewTime);
        }
      } else if (!this.playing) {
        this.updateParticles(delta);
      }

      this.shaderMaterials.forEach((material) => {
        const time = material.uniforms.uTime;
        if (time) time.value = this.playing ? this.playTime : this.elapsed;
      });

      this.records.forEach((record) => {
        if (record.helper) record.helper.updateMatrixWorld();
      });
      this.syncEditorGizmos();

      const renderCamera = this.renderCamera();
      this.updateEditorGrid(renderCamera);
      this.updateAtmosphere(delta, renderCamera);
      this.renderFrame(renderCamera);
      this.cpu = performance.now() - started;

      this.frames += 1;
      if (now - this.lastStats > 500) {
        const stats: Stats = {
          fps: Math.round((this.frames * 1000) / (now - this.lastStats)),
          cpu: Number(this.cpu.toFixed(2)),
          frame: Number((1000 / Math.max(1, (now - this.lastStats) / this.frames)).toFixed(2)),
          triangles: this.renderer.info.render.triangles,
          calls: this.renderer.info.render.calls,
          geometries: this.renderer.info.memory.geometries,
          textures: this.renderer.info.memory.textures,
          bodies: this.physics?.entries.size ?? this.countBodies(),
          nodes: this.activeScene.nodes.length,
        };
        this.callbacks.onStats?.(stats);
        this.frames = 0;
        this.lastStats = now;
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  private syncReferencePlane(): void {
    if (!this.referencePlane) return;
    const visible = !this.playing && this.getWorkspace() === "3d";
    this.referencePlane.visible = visible;
  }

  private renderCamera(): THREE.Camera {
    if (this.playing && this.player) return this.player.camera;
    const active = this.getActiveCameraObject();
    if (active && (this.playing || this.activeScene.settings.cameraPreview)) return active;
    return this.editorCamera;
  }

  private updatePlayerController(delta: number): void {
    if (!this.player) return;
    const down = this.inputs.has("KeyS") || this.inputs.has("ArrowDown");
    const up = this.inputs.has("KeyW") || this.inputs.has("ArrowUp");
    const left = this.inputs.has("KeyA") || this.inputs.has("ArrowLeft");
    const right = this.inputs.has("KeyD") || this.inputs.has("ArrowRight");
    const input: PlayerInputState = {
      forward: (up ? 1 : 0) - (down ? 1 : 0),
      strafe: (right ? 1 : 0) - (left ? 1 : 0),
      sprint: this.inputs.has("ShiftLeft") || this.inputs.has("ShiftRight"),
      jump: this.pressed.has("Space"),
    };
    this.player.update(delta, input);
  }

  private startPlayer(): void {
    this.player = null;
    this.playerNodeId = null;
    if (this.getWorkspace() !== "3d") return;
    const data = this.activeScene.nodes.find((node) => node.player?.enabled && node.type !== "root");
    if (!data?.player) return;
    const record = this.records.get(data.id);
    if (!record) return;
    const playerObject = record.object;
    const colliders = this.playerColliders(playerObject);
    this.player = new PlayerController(
      { ...DEFAULT_PLAYER, ...data.player },
      playerObject,
      () => colliders,
    );
    this.player.resize(this.editor3D.aspect);
    this.playerNodeId = data.id;
    this.log(`Jogador ativo: ${data.name} · câmera em ${data.player.cameraMode === "first" ? "1ª" : "3ª"} pessoa`, "info");
  }

  private playerColliders(playerObject: THREE.Object3D): THREE.Object3D[] {
    const colliders: THREE.Object3D[] = [];
    this.records.forEach((record) => {
      const type = record.data.type;
      if (type !== "mesh" && type !== "sprite") return;
      if (!record.data.visible) return;
      let cursor: THREE.Object3D | null = record.object;
      while (cursor) {
        if (cursor === playerObject) return;
        cursor = cursor.parent;
      }
      colliders.push(record.object);
    });
    return colliders;
  }

  private updateModelAnimations(delta: number): void {
    this.records.forEach((record) => {
      if (record.data.visible && record.modelMixer) record.modelMixer.update(delta);
    });
  }

  private skyboxActive(settings: SceneSettings = this.activeScene.settings): boolean {
    return this.getWorkspace() === "3d" && Boolean(settings.skybox?.enabled && settings.skybox.modelAssetId && this.skyboxRoot?.visible);
  }

  private applyAtmosphereScene(scene: THREE.Scene, settings: SceneSettings): void {
    const workspace = this.getWorkspace() === "3d";
    const skybox = workspace && this.skyboxActive(settings);
    const active = settings.sky.enabled && workspace && !skybox;
    const animeSky = active && settings.sky.animeSky;
    this.atmosphere.setVisible(active);
    this.atmosphere.setDomeVisible(!animeSky);
    if (skybox) {
      scene.background = null;
      scene.fog = settings.fogEnabled
        ? new THREE.Fog(settings.fogColor, settings.fogNear, settings.fogFar)
        : null;
    } else if (active) {
      scene.background = animeSky ? this.atmosphere.animeBackground : null;
      const backgroundRotation = (scene as THREE.Scene & { backgroundRotation?: THREE.Euler }).backgroundRotation;
      backgroundRotation?.set(0, THREE.MathUtils.degToRad(settings.sky.animeRotation), 0);
      if (settings.fogEnabled) {
        scene.fog = new THREE.Fog(settings.fogColor, settings.fogNear, settings.fogFar);
      } else {
        const weather = settings.weather;
        const storm = weather.mode === "storm" ? 1 : weather.mode === "rain" ? 0.55 : weather.mode === "snow" ? 0.42 : 0;
        const density = 0.0012 + settings.sky.haze * 0.008 + weather.intensity * 0.003 + storm * 0.007;
        scene.fog = new THREE.FogExp2(settings.sky.horizonColor, density);
      }
    } else {
      scene.background = new THREE.Color(settings.background);
      scene.fog = settings.fogEnabled
        ? new THREE.Fog(settings.fogColor, settings.fogNear, settings.fogFar)
        : null;
    }
  }

  private renderFrame(camera: THREE.Camera): void {
    if (!this.skyboxRoot?.visible || !this.skyboxActive()) {
      this.renderer.render(this.scene, camera);
      return;
    }
    this.skyboxCamera.fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 75;
    this.skyboxCamera.aspect = this.editor3D.aspect;
    this.skyboxCamera.updateProjectionMatrix();
    camera.getWorldQuaternion(this.skyboxCamera.quaternion);
    this.skyboxCamera.position.set(0, 0, 0);
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.skyboxScene, this.skyboxCamera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, camera);
    this.renderer.autoClear = true;
  }

  private syncSkybox(): void {
    const settings = this.activeScene.settings;
    normalizeAtmosphere(settings);
    const wanted = settings.skybox.enabled ? settings.skybox.modelAssetId : null;
    if (!wanted) {
      if (this.skyboxRoot) this.skyboxRoot.visible = false;
      this.applyAtmosphereScene(this.scene, settings);
      return;
    }
    if (this.skyboxAssetId === wanted && this.skyboxRoot) {
      this.skyboxRoot.visible = true;
      this.applySkyboxTransform();
      this.applyAtmosphereScene(this.scene, settings);
      return;
    }
    this.loadSkybox(wanted);
  }

  private loadSkybox(assetId: string): void {
    const asset = this.project.assets.models.find((item) => item.id === assetId);
    if (!asset) return;
    const request = ++this.skyboxRequest;
    this.skyboxAssetId = assetId;
    if (this.skyboxRoot) this.skyboxRoot.visible = false;
    this.applyAtmosphereScene(this.scene, this.activeScene.settings);
    new GLTFLoader().load(
      asset.dataUrl,
      (gltf) => {
        if (request !== this.skyboxRequest) {
          this.disposeObjectTree(gltf.scene);
          return;
        }
        if (this.skyboxRoot) {
          this.skyboxScene.remove(this.skyboxRoot);
          this.disposeObjectTree(this.skyboxRoot);
        }
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const radius = Math.max(size.x, size.y, size.z, 0.001) / 2;
        root.position.sub(center);
        root.scale.setScalar(100 / radius);
        root.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = false;
          child.receiveShadow = false;
          child.renderOrder = -1000;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => {
            material.side = THREE.DoubleSide;
            material.depthWrite = false;
            material.depthTest = false;
            material.fog = false;
            material.needsUpdate = true;
          });
        });
        const holder = new THREE.Group();
        holder.name = "Skybox";
        holder.add(root);
        this.skyboxRoot = holder;
        this.skyboxScene.add(holder);
        this.applySkyboxTransform();
        this.applyAtmosphereScene(this.scene, this.activeScene.settings);
        this.log(`Skybox carregado: ${asset.name}`, "info");
      },
      undefined,
      () => {
        if (request !== this.skyboxRequest) return;
        this.skyboxAssetId = null;
        this.applyAtmosphereScene(this.scene, this.activeScene.settings);
        this.log(`Falha ao carregar skybox ${asset.name}`, "error");
      },
    );
  }

  private applySkyboxTransform(): void {
    if (!this.skyboxRoot) return;
    const settings = this.activeScene.settings.skybox;
    this.skyboxRoot.rotation.set(0, THREE.MathUtils.degToRad(settings.rotation), 0);
    const intensity = Math.max(0, settings.intensity);
    this.skyboxAmbient.intensity = 1.8 * intensity;
    this.skyboxKey.intensity = 1.4 * intensity;
  }

  private clearSkybox(): void {
    this.skyboxRequest += 1;
    if (this.skyboxRoot) {
      this.skyboxScene.remove(this.skyboxRoot);
      this.disposeObjectTree(this.skyboxRoot);
    }
    this.skyboxRoot = null;
    this.skyboxAssetId = null;
    this.applyAtmosphereScene(this.scene, this.activeScene.settings);
  }

  private updateEditorGrid(camera: THREE.Camera): void {
    const settings = this.activeScene.settings;
    const visible = !this.playing && settings.gridVisible && this.getWorkspace() === "3d";
    this.renderer.getDrawingBufferSize(this.gridViewport);
    const cell = settings.gridSize / Math.max(1, settings.gridDivisions);
    this.grid3D.update(camera, this.gridViewport, cell, visible);
    this.syncReferencePlane();
    this.grid2D.visible = !this.playing && settings.gridVisible && this.getWorkspace() === "2d";
  }

  private updateAtmosphere(delta: number, camera: THREE.Camera): void {
    const settings = this.activeScene.settings;
    normalizeAtmosphere(settings);
    if (this.skyboxActive(settings)) {
      this.atmosphere.setVisible(false);
      return;
    }
    if (this.getWorkspace() !== "3d" || !settings.sky.enabled) {
      this.atmosphere.setVisible(false);
      return;
    }
    this.atmosphere.setVisible(true);
    const time = this.atmosphere.update(delta, camera, settings.sky, settings.weather);
    if (settings.sky.autoCycle) {
      settings.sky.timeOfDay = time;
      this.atmosphereSaveAt += delta;
      if (this.atmosphereSaveAt > 4) {
        this.atmosphereSaveAt = 0;
        this.callbacks.onSceneSettings?.(this.getSceneSettings());
        this.queueSave();
      }
    }
  }

  private updateAnimations(): void {
    if (this.animationTreeRuntime) return;
    for (const clip of this.activeScene.clips) {
      if (!clip.autoplay) continue;
      const duration = Math.max(0.001, clip.duration);
      const time = clip.loop ? this.playTime % duration : Math.min(this.playTime, duration);
      this.applyClip(clip, time);
    }
  }

  applyClip(clip: AnimationClip, time: number): void {
    for (const track of clip.tracks) {
      const record = this.records.get(track.nodeId);
      if (!record) continue;
      const value = sampleTrack(track, time);
      if (value === null) continue;
      this.applyTrackValue(record, track, value);
    }
  }

  private applyTrackValue(record: NodeRecord, track: AnimTrack, value: AnimKeyframe["value"]): void {
    const target = track.boneName ? record.object.getObjectByName(track.boneName) : record.object;
    if (!target) return;
    if (track.property === "position" && Array.isArray(value)) {
      target.position.set(value[0] ?? 0, value[1] ?? 0, value[2] ?? 0);
    } else if (track.property === "rotation" && Array.isArray(value)) {
      target.rotation.set((value[0] ?? 0) * DEG, (value[1] ?? 0) * DEG, (value[2] ?? 0) * DEG);
    } else if (track.property === "scale" && Array.isArray(value)) {
      target.scale.set(value[0] ?? 1, value[1] ?? 1, value[2] ?? 1);
    } else if (track.property === "visible") {
      target.visible = Boolean(value);
    } else if (track.property === "opacity" && record.material) {
      const material = record.material as THREE.Material & { opacity: number; transparent: boolean };
      material.opacity = Number(value);
      material.transparent = Number(value) < 1;
      material.needsUpdate = true;
    } else if (track.property === "color" && record.material && "color" in record.material) {
      (record.material as THREE.MeshStandardMaterial).color.set(String(value));
    }
  }

  private startAnimationTree(preview = false): void {
    const tree = this.activeScene.animationTree;
    this.animationTreeRuntime = null;
    this.previewTree = preview;
    if (!tree?.enabled || tree.states.length === 0) return;
    const state = tree.states.find((item) => item.id === tree.startStateId) ?? tree.states[0];
    if (!state) return;
    const params: Record<string, number | boolean> = {};
    for (const parameter of tree.parameters) params[parameter.name] = parameter.type === "trigger" ? false : parameter.value;
    this.animationTreeRuntime = { stateId: state.id, stateTime: 0, stateFinished: false, transition: null, params };
    this.applyClip(this.treeClip(state), 0);
  }

  private treeClip(state: AnimationTreeState): AnimationClip {
    return this.activeScene.clips.find((clip) => clip.id === state.clipId) ?? {
      id: state.clipId,
      name: state.name,
      duration: 0.001,
      loop: false,
      autoplay: false,
      tracks: [],
    };
  }

  private animationTreeConditionMet(transition: AnimationTreeTransition, tree: AnimationTree, runtime: AnimationTreeRuntime): boolean {
    if (transition.condition === "auto") return runtime.stateFinished;
    const parameter = tree.parameters.find((item) => item.id === transition.parameterId);
    if (!parameter) return false;
    const current = runtime.params[parameter.name];
    if (transition.condition === "trigger") {
      if (!Boolean(current)) return false;
      runtime.params[parameter.name] = false;
      return true;
    }
    if (transition.condition === "bool") {
      const matches = Boolean(current) === Boolean(transition.value);
      return transition.compare === "!=" ? !matches : matches;
    }
    const left = Number(current);
    const right = Number(transition.value);
    if (transition.compare === ">") return left > right;
    if (transition.compare === ">=") return left >= right;
    if (transition.compare === "<") return left < right;
    if (transition.compare === "<=") return left <= right;
    if (transition.compare === "!=") return left !== right;
    return left === right;
  }

  private stepAnimationTree(delta: number): void {
    const tree = this.activeScene.animationTree;
    const runtime = this.animationTreeRuntime;
    if (!tree?.enabled || !runtime) return;
    const runtimeTransition = runtime.transition;
    if (runtimeTransition) {
      const fromState = tree.states.find((item) => item.id === runtimeTransition.fromId);
      const toState = tree.states.find((item) => item.id === runtimeTransition.toId);
      if (!fromState || !toState) {
        runtime.transition = null;
        return;
      }
      const fromClip = this.treeClip(fromState);
      const toClip = this.treeClip(toState);
      runtimeTransition.elapsed += delta;
      runtimeTransition.fromTime = this.advanceClipTime(fromClip, runtimeTransition.fromTime, delta * fromState.speed);
      runtimeTransition.toTime = this.advanceClipTime(toClip, runtimeTransition.toTime, delta * toState.speed);
      const weight = runtimeTransition.duration <= 0 ? 1 : Math.min(1, runtimeTransition.elapsed / runtimeTransition.duration);
      if (weight >= 1) {
        runtime.stateId = toState.id;
        runtime.stateTime = runtimeTransition.toTime;
        runtime.transition = null;
        runtime.stateFinished = false;
        this.applyClip(toClip, runtime.stateTime);
      } else {
        this.applyClipBlend(fromClip, runtimeTransition.fromTime, toClip, runtimeTransition.toTime, weight);
      }
      return;
    }
    const state = tree.states.find((item) => item.id === runtime.stateId);
    if (!state) return;
    const clip = this.treeClip(state);
    const duration = Math.max(0.001, clip.duration);
    runtime.stateTime += delta * Math.max(0, state.speed);
    if (clip.loop) {
      if (runtime.stateTime >= duration) {
        runtime.stateFinished = true;
        runtime.stateTime %= duration;
      }
    } else if (runtime.stateTime >= duration) {
      runtime.stateTime = duration;
      runtime.stateFinished = true;
    }
    const transition = tree.transitions.find((item) => item.from === state.id && this.animationTreeConditionMet(item, tree, runtime));
    if (transition) {
      const next = tree.states.find((item) => item.id === transition.to);
      if (next) {
        runtime.transition = {
          fromId: state.id,
          toId: next.id,
          elapsed: 0,
          duration: Math.max(0, transition.duration),
          fromTime: runtime.stateTime,
          toTime: 0,
        };
        runtime.stateFinished = false;
        this.applyClipBlend(clip, runtime.stateTime, this.treeClip(next), 0, 0);
        return;
      }
    }
    this.applyClip(clip, runtime.stateTime);
  }

  private advanceClipTime(clip: AnimationClip, time: number, delta: number): number {
    const duration = Math.max(0.001, clip.duration);
    const next = time + delta;
    if (clip.loop) return next % duration;
    return Math.min(duration, next);
  }

  private applyClipBlend(a: AnimationClip, timeA: number, b: AnimationClip, timeB: number, weight: number): void {
    const tracks = new Map<string, { track: AnimTrack; valueA: AnimKeyframe["value"] | null; valueB: AnimKeyframe["value"] | null }>();
    const add = (clip: AnimationClip, time: number, side: "valueA" | "valueB") => {
      for (const track of clip.tracks) {
        const key = `${track.nodeId}|${track.boneName ?? ""}|${track.property}`;
        const entry = tracks.get(key) ?? { track, valueA: null, valueB: null };
        entry[side] = sampleTrack(track, time);
        tracks.set(key, entry);
      }
    };
    add(a, timeA, "valueA");
    add(b, timeB, "valueB");
    for (const entry of tracks.values()) {
      const record = this.records.get(entry.track.nodeId);
      if (!record) continue;
      const value = entry.valueA === null ? entry.valueB : entry.valueB === null ? entry.valueA : this.blendTrackValue(entry.track, entry.valueA, entry.valueB, weight);
      if (value !== null) this.applyTrackValue(record, entry.track, value);
    }
  }

  private blendTrackValue(track: AnimTrack, a: AnimKeyframe["value"], b: AnimKeyframe["value"], t: number): AnimKeyframe["value"] {
    if (Array.isArray(a) && Array.isArray(b)) return a.map((value, index) => value + ((b[index] ?? value) - value) * t);
    if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
    if (typeof a === "string" && typeof b === "string") return track.property === "color" ? lerpColor(a, b, t) : (t < 1 ? a : b);
    return t < 0.5 ? a : b;
  }

  private updateParticles(delta: number): void {
    this.particleStates.forEach((state) => {
      const { positions, velocities, life, count, source } = state;
      for (let i = 0; i < count; i += 1) {
        life[i] += delta;
        positions[i * 3] += velocities[i * 3] * delta;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * delta;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * delta;
        velocities[i * 3 + 1] -= source.gravity * delta;
        if (life[i] > source.lifetime || positions[i * 3 + 1] < -source.spread) {
          life[i] = 0;
          positions[i * 3] = (Math.random() - 0.5) * source.spread;
          positions[i * 3 + 1] = source.spread * 0.5;
          positions[i * 3 + 2] = (Math.random() - 0.5) * source.spread;
          velocities[i * 3] = (Math.random() - 0.5) * source.speed;
          velocities[i * 3 + 1] = Math.random() * source.speed;
          velocities[i * 3 + 2] = (Math.random() - 0.5) * source.speed;
        }
      }
      const attribute = state.points.geometry.getAttribute("position") as THREE.BufferAttribute;
      attribute.needsUpdate = true;
    });
  }

  private updateScripts(delta: number): void {
    for (const instance of this.scriptInstances) {
      if (!instance.update) continue;
      instance.api.time = this.playTime;
      instance.api.delta = delta;
      try {
        instance.update(instance.api, delta);
      } catch (error) {
        this.log(`Erro em ${instance.assetId}: ${(error as Error).message}`, "error");
        instance.update = undefined;
      }
    }
    this.pressed.clear();
  }

  resize(): void {
    if (this.disposed) return;
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth ?? this.canvas.clientWidth ?? 1);
    const height = Math.max(1, parent?.clientHeight ?? this.canvas.clientHeight ?? 1);
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.editor3D.aspect = aspect;
    this.editor3D.updateProjectionMatrix();
    this.player?.resize(aspect);
    const half = 7.5;
    this.editor2D.left = -half * aspect;
    this.editor2D.right = half * aspect;
    this.editor2D.top = half;
    this.editor2D.bottom = -half;
    this.editor2D.updateProjectionMatrix();
    this.updateCameraProjections();
  }

  private updateCameraProjections(): void {
    const aspect = Math.max(0.0001, this.editor3D.aspect);
    this.records.forEach((record) => {
      if (record.object instanceof THREE.PerspectiveCamera) {
        record.object.aspect = aspect;
        record.object.updateProjectionMatrix();
      } else if (record.object instanceof THREE.OrthographicCamera && record.data.camera) {
        this.updateOrthoCamera(record.object, record.data.camera);
      }
    });
  }

  private updateOrthoCamera(camera: THREE.OrthographicCamera, component: CameraComponent): void {
    const aspect = Math.max(0.0001, this.editor3D.aspect);
    const half = Math.max(0.1, component.orthoSize / 2);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.near = Math.max(0.01, component.near);
    camera.far = Math.max(1, component.far);
    camera.updateProjectionMatrix();
  }

  private rebuild2DGrid(size: number, divisions: number): void {
    const geometry = this.create2DGrid(size, divisions).geometry;
    this.grid2D.geometry.dispose();
    this.grid2D.geometry = geometry;
  }

  // -------------------------------------------------------------- selection

  getTree(): TreeNode[] {
    const root = this.activeScene.nodes.find((node) => node.type === "root");
    if (!root) return [];
    const build = (data: NodeData): TreeNode => ({
      id: data.id,
      name: data.name,
      type: data.type,
      workspace: this.activeScene.workspace,
      visible: data.visible,
      uiKind: data.ui?.kind,
      children: data.children
        .map((id) => this.activeScene.nodes.find((node) => node.id === id))
        .filter((child): child is NodeData => Boolean(child))
        .map(build),
    });
    return [build(root)];
  }

  getSceneNodes(): NodeData[] {
    return clone(this.activeScene.nodes);
  }

  triggerUiEvent(nodeId: string, event: string): void {
    const node = this.activeScene.nodes.find((item) => item.id === nodeId);
    if (!node?.ui) return;
    this.callbacks.onUiEvent?.(nodeId, event);
    this.log(`UI: ${node.name} · ${event}`, "info");
  }

  getSelection(): EditorSelection | null {
    if (this.selectedAsset) return { ...this.selectedAsset };
    if (!this.selectedNodeId) return null;
    const data = this.activeScene.nodes.find((node) => node.id === this.selectedNodeId);
    if (!data) return null;
    return { kind: "node", node: clone(data), workspace: this.activeScene.workspace };
  }

  selectNode(id: string | null, emit = true): void {
    this.selectedAsset = null;
    this.selectedNodeId = id;
    this.records.forEach((record) => this.removeHelper(record));
    this.transform.detach();
    if (!id) {
      if (emit) this.callbacks.onSelection?.(null);
      return;
    }
    const record = this.records.get(id);
    if (!record) {
      if (emit) this.callbacks.onSelection?.(null);
      return;
    }
    if (record.data.type !== "root") {
      const helper = this.createHelper(record);
      if (helper) record.helper = helper;
      if (this.tool !== "select" && !this.playing) this.transform.attach(record.object);
    }
    if (emit) {
      this.callbacks.onSelection?.(this.getSelection());
      this.emitPluginEvent("selectionChanged", this.getSelection());
    }
  }

  selectAsset(assetKind: AssetKind, assetId: string): void {
    this.selectedAsset = { kind: "asset", assetKind, assetId };
    this.selectedNodeId = null;
    this.records.forEach((record) => this.removeHelper(record));
    this.transform.detach();
    this.callbacks.onSelection?.(this.getSelection());
  }

  private gizmoKind(data: NodeData): string | null {
    if (data.type === "camera" || data.type === "light" || data.type === "audio" || data.type === "particles") return data.type;
    if (data.type === "group" || data.type === "folder") {
      const hasRenderable = this.activeScene.nodes.some((node) => {
        if (node.type !== "mesh" && node.type !== "sprite" && node.type !== "ui") return false;
        let cursor = node.parentId;
        while (cursor) {
          if (cursor === data.id) return true;
          cursor = this.activeScene.nodes.find((item) => item.id === cursor)?.parentId ?? null;
        }
        return false;
      });
      return hasRenderable ? null : data.type;
    }
    return null;
  }

  private editorIconTexture(kind: string): THREE.Texture {
    const cached = this.editorIconTextures.get(kind);
    if (cached) return cached;
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return new THREE.CanvasTexture(canvas);
    const colors: Record<string, string> = { camera: "#7dd3fc", light: "#fbbf24", audio: "#a78bfa", particles: "#f472b6", group: "#94a3b8", folder: "#94a3b8" };
    const color = colors[kind] ?? "#94a3b8";
    context.clearRect(0, 0, size, size);
    context.fillStyle = "rgba(8, 13, 21, 0.9)";
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(4, 4, 56, 56, 14);
    context.fill();
    context.stroke();
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (kind === "camera") {
      context.strokeRect(18, 25, 22, 16);
      context.beginPath();
      context.moveTo(40, 29);
      context.lineTo(48, 24);
      context.lineTo(48, 42);
      context.lineTo(40, 37);
      context.stroke();
      context.beginPath();
      context.arc(29, 33, 5, 0, Math.PI * 2);
      context.stroke();
    } else if (kind === "light") {
      context.beginPath();
      context.arc(32, 32, 9, 0, Math.PI * 2);
      context.fill();
      for (let index = 0; index < 8; index += 1) {
        const angle = (Math.PI * 2 * index) / 8;
        context.beginPath();
        context.moveTo(32 + Math.cos(angle) * 14, 32 + Math.sin(angle) * 14);
        context.lineTo(32 + Math.cos(angle) * 20, 32 + Math.sin(angle) * 20);
        context.stroke();
      }
    } else if (kind === "audio") {
      context.beginPath();
      context.moveTo(20, 27);
      context.lineTo(28, 27);
      context.lineTo(37, 20);
      context.lineTo(37, 44);
      context.lineTo(28, 37);
      context.lineTo(20, 37);
      context.closePath();
      context.fill();
      context.beginPath();
      context.arc(40, 32, 8, -0.8, 0.8);
      context.stroke();
      context.beginPath();
      context.arc(40, 32, 13, -0.7, 0.7);
      context.stroke();
    } else if (kind === "particles") {
      for (const [x, y, r] of [[22, 24, 4], [38, 20, 3], [43, 39, 5], [25, 43, 3]] as Array<[number, number, number]>) {
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      context.beginPath();
      context.moveTo(17, 24);
      context.lineTo(28, 24);
      context.lineTo(33, 29);
      context.lineTo(47, 29);
      context.lineTo(47, 44);
      context.lineTo(17, 44);
      context.closePath();
      context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.editorIconTextures.set(kind, texture);
    return texture;
  }

  private syncEditorGizmos(): void {
    this.editorGizmos.visible = !this.playing && this.getWorkspace() === "3d";
    if (!this.editorGizmos.visible) return;
    const wanted = new Set<string>();
    const position = new THREE.Vector3();
    for (const data of this.activeScene.nodes) {
      if (data.type === "root" || !data.visible) continue;
      const kind = this.gizmoKind(data);
      if (!kind) continue;
      const record = this.records.get(data.id);
      if (!record) continue;
      wanted.add(data.id);
      let sprite = this.editorGizmos.getObjectByName(`gizmo:${data.id}`) as THREE.Sprite | null;
      if (!sprite) {
        sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.editorIconTexture(kind),
          transparent: true,
          depthTest: false,
          depthWrite: false,
          sizeAttenuation: false,
        }));
        sprite.name = `gizmo:${data.id}`;
        sprite.renderOrder = 1000;
        sprite.scale.set(0.024, 0.024, 1);
        sprite.raycast = () => undefined;
        this.editorGizmos.add(sprite);
      }
      record.object.getWorldPosition(position);
      sprite.position.copy(position);
    }
    for (const child of [...this.editorGizmos.children]) {
      const id = child.name.startsWith("gizmo:") ? child.name.slice(6) : "";
      if (!wanted.has(id)) {
        this.editorGizmos.remove(child);
        if (child instanceof THREE.Sprite) child.material.dispose();
      }
    }
  }

  private createHelper(record: NodeRecord): THREE.Object3D | null {
    const scene = this.scene;
    if (record.data.type === "camera" && record.object instanceof THREE.Camera) {
      const helper = new THREE.CameraHelper(record.object);
      scene.add(helper);
      return helper;
    }
    if (record.data.type === "mesh" || record.data.type === "sprite" || record.data.type === "group") {
      const box = new THREE.BoxHelper(record.object, 0x2f81f7);
      box.material.depthTest = false;
      box.material.transparent = true;
      box.material.opacity = 0.85;
      scene.add(box);
      return box;
    }
    return null;
  }

  private removeHelper(record: NodeRecord): void {
    if (!record.helper) return;
    record.helper.parent?.remove(record.helper);
    if (record.helper instanceof THREE.BoxHelper) {
      record.helper.geometry.dispose();
      (record.helper.material as THREE.Material).dispose();
    }
    record.helper = null;
  }

  private getActiveCameraNode(): NodeData | null {
    return (
      this.activeScene.nodes.find(
        (node) => node.type === "camera" && node.camera?.active && this.records.has(node.id),
      ) ?? null
    );
  }

  private getActiveCameraObject(): THREE.Camera | null {
    const data = this.getActiveCameraNode();
    if (!data) return null;
    const object = this.records.get(data.id)?.object;
    return object instanceof THREE.Camera ? object : null;
  }

  getActiveCameraId(): string | null {
    return this.getActiveCameraNode()?.id ?? null;
  }

  setActiveCamera(id: string | null): void {
    for (const node of this.activeScene.nodes) {
      if (node.type === "camera" && node.camera) node.camera.active = node.id === id;
    }
    this.updateCameraProjections();
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.log(id ? `Câmera ativa: ${this.activeScene.nodes.find((node) => node.id === id)?.name}` : "Nenhuma câmera ativa");
    this.queueSave();
  }

  // ------------------------------------------------------------- gizmo/tools

  setTool(tool: ToolMode): void {
    this.tool = tool;
    this.transform.setMode(tool === "select" ? "translate" : tool);
    this.applyToolAxes();
    this.transform.detach();
    this.records.forEach((record) => this.removeHelper(record));
    if (this.selectedNodeId && tool !== "select" && !this.playing) {
      const record = this.records.get(this.selectedNodeId);
      if (record && record.data.type !== "root") this.transform.attach(record.object);
    }
  }

  setSpace(space: "world" | "local"): void {
    this.space = space;
    this.transform.setSpace(space);
  }

  getToolState(): { tool: ToolMode; space: "world" | "local"; snap: boolean; snapStep: number } {
    return { tool: this.tool, space: this.space, snap: this.snapEnabled, snapStep: this.snapStep };
  }

  setWireframeOverlay(enabled: boolean): void {
    this.wireframeOverlay = enabled;
    this.applyWireframeOverlay();
  }

  getWireframeOverlay(): boolean {
    return this.wireframeOverlay;
  }

  private applyWireframeOverlay(): void {
    this.records.forEach((record) => {
      const materials: THREE.Material[] = [];
      if (record.material) materials.push(record.material);
      record.object.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.userData.outline) {
          const material = child.material;
          if (Array.isArray(material)) materials.push(...material);
          else materials.push(material);
        }
      });
      materials.forEach((material) => {
        if ("wireframe" in material) {
          (material as THREE.MeshStandardMaterial).wireframe = this.wireframeOverlay;
          material.needsUpdate = true;
        }
      });
    });
  }

  setSnap(enabled: boolean, step = this.snapStep): void {
    this.snapEnabled = enabled;
    this.snapStep = Math.max(0.01, step);
    this.transform.setTranslationSnap(enabled ? this.snapStep : null);
    this.transform.setRotationSnap(enabled ? 15 * DEG : null);
    this.transform.setScaleSnap(enabled ? 0.1 : null);
  }

  private applyToolAxes(): void {
    if (this.getWorkspace() === "2d") {
      this.transform.showX = true;
      this.transform.showY = true;
      this.transform.showZ = this.tool === "rotate";
      if (this.tool === "rotate") {
        this.transform.showX = false;
        this.transform.showY = false;
      }
    } else {
      this.transform.showX = true;
      this.transform.showY = true;
      this.transform.showZ = true;
    }
  }

  frameSelected(): void {
    if (!this.selectedNodeId) return;
    const record = this.records.get(this.selectedNodeId);
    if (!record) return;
    const box = new THREE.Box3().setFromObject(record.object);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    if (this.getWorkspace() === "2d") {
      const height = Math.max(1, size.y);
      this.controls2D.target.set(center.x, center.y, 0);
      this.editor2D.position.set(center.x, center.y, 20);
      this.editor2D.zoom = clamp(5 / height, 0.2, 6);
      this.editor2D.updateProjectionMatrix();
    } else {
      const radius = Math.max(1, size.length() / 2);
      this.controls3D.target.copy(center);
      const direction = new THREE.Vector3(1, 0.65, 1).normalize();
      this.editor3D.position.copy(center).addScaledVector(direction, radius * 2.4 + 2);
      this.controls3D.update();
    }
  }

  resetView(): void {
    if (this.getWorkspace() === "2d") {
      this.controls2D.target.set(0, 0, 0);
      this.editor2D.position.set(0, 0, 20);
      this.editor2D.zoom = 1;
      this.editor2D.updateProjectionMatrix();
      this.controls2D.update();
    } else {
      this.controls3D.target.set(5.5, 4, 0);
      this.editor3D.position.set(5.5, 9, 30);
      this.controls3D.update();
    }
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener("pointerdown", (event) => {
      this.pointerDown = { x: event.clientX, y: event.clientY };
      if (this.playing && this.player && event.button === 0) {
        this.lookDragging = true;
        this.lookLast = { x: event.clientX, y: event.clientY };
        this.canvas.setPointerCapture?.(event.pointerId);
      }
      if (this.terrainBrush && event.button === 0 && !this.playing) {
        this.terrainStrokeActive = false;
        this.sculptTerrainAt(event.clientX, event.clientY);
        return;
      }
      if (this.weightPaint && event.button === 0 && !this.playing) this.paintWeightsAt(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (this.playing && this.player && this.lookDragging) {
        this.player.applyLook(event.clientX - this.lookLast.x, event.clientY - this.lookLast.y);
        this.lookLast = { x: event.clientX, y: event.clientY };
      }
      if (this.terrainBrush && !this.playing) {
        if (event.buttons & 1) this.sculptTerrainAt(event.clientX, event.clientY);
        else this.hoverTerrain(event.clientX, event.clientY);
      }
      if (this.weightPaint && (event.buttons & 1) && !this.playing) this.paintWeightsAt(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointerup", (event) => {
      this.lookDragging = false;
      if (this.terrainBrush) {
        this.terrainStrokeActive = false;
        if (event.button === 0) return;
      }
      if (this.weightPaint) return;
      if (this.playing || event.button !== 0) return;
      if (Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y) > 4) return;
      if (this.transform.axis) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.set(
        ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointer, this.editorCamera);
      const pickables: THREE.Object3D[] = [];
      this.records.forEach((record) => {
        if (record.data.type === "mesh" || record.data.type === "sprite" || record.data.type === "particles") {
          pickables.push(record.object);
        }
      });
      const hits = this.raycaster.intersectObjects(pickables, true);
      const first = hits.find((hit) => !hit.object.userData.physicsDebug);
      if (!first) {
        this.selectNode(null);
        return;
      }
      let object: THREE.Object3D | null = first.object;
      let nodeId: string | null = null;
      while (object && !nodeId) {
        if (typeof object.userData.nodeId === "string") nodeId = object.userData.nodeId;
        object = object.parent;
      }
      this.selectNode(nodeId);
    });
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
    if (this.playing) {
      this.inputs.add(event.code);
      this.pressed.add(event.code);
      if (event.code === "Space") event.preventDefault();
      return;
    }
    if (event.key === "q" || event.key === "Q") this.setTool("select");
    else if (event.key === "w" || event.key === "W") this.setTool("translate");
    else if (event.key === "e" || event.key === "E") this.setTool("rotate");
    else if (event.key === "r" || event.key === "R") this.setTool("scale");
    else if (event.key === "f" || event.key === "F") this.frameSelected();
    else if (event.key === "Delete" || event.key === "Backspace") this.deleteSelectedNode();
    else if (event.key === "Escape") this.selectNode(null);
    else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
      event.preventDefault();
      this.duplicateSelectedNode();
    } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void this.save();
    } else if (event.code === "Space") {
      event.preventDefault();
      if (this.playing) this.togglePause();
      else this.play();
    }
  }


  // --------------------------------------------------------------- workspace

  getWorkspace(): Workspace {
    return this.activeScene.workspace;
  }

  getProjectName(): string {
    return this.project.name;
  }

  renameProject(name: string): void {
    const clean = name.trim();
    if (!clean) return;
    this.project.name = clean;
    this.log(`Projeto renomeado para ${clean}`, "info");
    this.queueSave();
  }

  getScenes(): Array<{ id: string; name: string; workspace: Workspace; folderId: string | null }> {
    return this.project.scenes.map((scene) => ({ id: scene.id, name: scene.name, workspace: scene.workspace, folderId: scene.folderId ?? null }));
  }

  getActiveSceneId(): string {
    return this.activeSceneId;
  }

  setScene(id: string): void {
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene || scene.id === this.activeSceneId) return;
    this.setActiveScene(id);
  }

  createScene(workspace: Workspace = this.getWorkspace(), name?: string): string {
    const scene = createEmptyScene(workspace, name);
    scene.order = this.project.scenes.length;
    this.project.scenes.push(scene);
    this.setActiveScene(scene.id);
    this.queueSave();
    this.log(`Cena ${scene.name} criada`, "info");
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onClips?.(clone(scene.clips));
    this.callbacks.onSceneSettings?.(clone(scene.settings));
    return scene.id;
  }

  renameScene(id: string, name: string): void {
    const clean = name.trim();
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene || !clean) return;
    scene.name = clean;
    if (id === this.activeSceneId) this.callbacks.onTree?.(this.getTree());
    this.queueSave();
    this.log(`Cena renomeada para ${clean}`, "info");
  }

  duplicateScene(id: string): string | null {
    const source = this.project.scenes.find((item) => item.id === id);
    if (!source) return null;
    const scene = clone(source);
    scene.id = uid();
    scene.name = this.uniqueSceneName(`${source.name} Cópia`);
    const nodeIds = new Map(source.nodes.map((node) => [node.id, uid()]));
    scene.nodes = scene.nodes.map((node) => ({
      ...node,
      id: nodeIds.get(node.id) ?? uid(),
      parentId: node.parentId ? nodeIds.get(node.parentId) ?? null : null,
      children: node.children.map((childId) => nodeIds.get(childId)).filter((value): value is string => Boolean(value)),
      scripts: node.scripts.map((ref) => ({ ...ref })),
    }));
    scene.clips = scene.clips.map((clip) => ({
      ...clip,
      id: uid(),
      tracks: clip.tracks.map((track) => ({
        ...track,
        id: uid(),
        nodeId: nodeIds.get(track.nodeId) ?? track.nodeId,
        keys: track.keys.map((key) => ({ ...key, id: uid() })),
      })),
    }));
    scene.order = this.project.scenes.length;
    scene.dependencies = (source.dependencies ?? []).filter((dependencyId) => dependencyId !== source.id);
    scene.connections = (source.connections ?? []).map((connection) => ({ ...connection, id: uid(), fromSceneId: scene.id }));
    this.project.scenes.push(scene);
    this.setActiveScene(scene.id);
    this.queueSave();
    this.log(`Cena ${scene.name} duplicada`, "info");
    return scene.id;
  }

  deleteScene(id: string): boolean {
    if (this.project.scenes.length <= 1) {
      this.log("O projeto precisa manter ao menos uma cena", "warn");
      return false;
    }
    const index = this.project.scenes.findIndex((item) => item.id === id);
    if (index < 0) return false;
    this.unloadScenesOf(id);
    const [removed] = this.project.scenes.splice(index, 1);
    const next = this.project.scenes[Math.max(0, index - 1)] ?? this.project.scenes[0];
    if (this.project.mainSceneId === removed.id && next) this.project.mainSceneId = next.id;
    if (removed.id === this.activeSceneId) {
      this.setActiveScene(next.id);
    } else {
      this.queueSave();
    }
    this.log(`Cena ${removed.name} excluída`, "info");
    return true;
  }

  private uniqueSceneName(base: string): string {
    const names = new Set(this.project.scenes.map((scene) => scene.name));
    if (!names.has(base)) return base;
    let index = 2;
    while (names.has(`${base} ${index}`)) index += 1;
    return `${base} ${index}`;
  }

  setWorkspace(workspace: Workspace): void {
    const scene = this.project.scenes.find((item) => item.workspace === workspace);
    if (!scene) {
      this.log(`Não existe cena ${workspace.toUpperCase()}`, "warn");
      return;
    }
    if (workspace !== "3d") this.setTerrainCursorVisible(false);
    if (scene.id === this.activeSceneId) return;
    this.setActiveScene(scene.id);
    this.callbacks.onClips?.(clone(scene.clips));
    this.callbacks.onSceneSettings?.(clone(scene.settings));
  }

  // ------------------------------------------------------------- scene manager

  getMainSceneId(): string {
    return this.project.mainSceneId;
  }

  playFromMainScene(): void {
    const id = this.project.mainSceneId;
    if (id && id !== this.activeSceneId) this.setScene(id);
    this.play();
  }

  setMainScene(id: string): boolean {
    if (!this.project.scenes.some((scene) => scene.id === id)) return false;
    this.project.mainSceneId = id;
    this.emitPluginEvent("sceneChanged", id);
    this.queueSave();
    this.log(`Cena principal: ${this.project.scenes.find((scene) => scene.id === id)?.name}`, "info");
    return true;
  }

  updateSceneManager(id: string, patch: Partial<Pick<SceneData, "description" | "tags" | "loadMode" | "loadOnStart" | "order" | "transition">>): void {
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene) return;
    if (patch.description !== undefined) scene.description = patch.description;
    if (patch.tags !== undefined) scene.tags = patch.tags.map((tag) => tag.trim()).filter(Boolean);
    if (patch.loadMode !== undefined) scene.loadMode = patch.loadMode;
    if (patch.loadOnStart !== undefined) scene.loadOnStart = patch.loadOnStart;
    if (patch.order !== undefined) scene.order = patch.order;
    if (patch.transition !== undefined) scene.transition = { ...patch.transition };
    if (id === this.activeSceneId) this.callbacks.onTree?.(this.getTree());
    this.emitPluginEvent("sceneChanged", scene.id);
    this.queueSave();
  }

  reorderScenes(ids: string[]): void {
    const order = new Map(ids.map((id, index) => [id, index]));
    this.project.scenes.sort((a, b) => (order.get(a.id) ?? a.order ?? 0) - (order.get(b.id) ?? b.order ?? 0));
    this.project.scenes.forEach((scene, index) => { scene.order = index; });
    this.queueSave();
  }

  addSceneDependency(sceneId: string, dependencyId: string): boolean {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    const dependency = this.project.scenes.find((item) => item.id === dependencyId);
    if (!scene || !dependency || scene.id === dependency.id) return false;
    if (this.wouldCreateSceneCycle(sceneId, dependencyId)) {
      this.log("Dependência recusada: criaria um ciclo entre cenas", "warn");
      return false;
    }
    if (!scene.dependencies) scene.dependencies = [];
    if (scene.dependencies.includes(dependencyId)) return false;
    scene.dependencies.push(dependencyId);
    this.emitPluginEvent("sceneChanged", scene.id);
    this.queueSave();
    return true;
  }

  removeSceneDependency(sceneId: string, dependencyId: string): void {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    if (!scene?.dependencies) return;
    scene.dependencies = scene.dependencies.filter((id) => id !== dependencyId);
    this.emitPluginEvent("sceneChanged", scene.id);
    this.queueSave();
  }

  private wouldCreateSceneCycle(sceneId: string, dependencyId: string): boolean {
    const visit = (id: string, seen: Set<string>): boolean => {
      if (id === sceneId) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      const scene = this.project.scenes.find((item) => item.id === id);
      return Boolean(scene?.dependencies?.some((next) => visit(next, seen)));
    };
    return visit(dependencyId, new Set());
  }

  addSceneConnection(fromSceneId: string, toSceneId: string, kind: SceneConnectionKind = "load", label = ""): SceneConnection | null {
    const from = this.project.scenes.find((item) => item.id === fromSceneId);
    const to = this.project.scenes.find((item) => item.id === toSceneId);
    if (!from || !to || from.id === to.id) return null;
    const connection: SceneConnection = {
      id: uid(),
      fromSceneId,
      toSceneId,
      kind,
      label: label.trim(),
    };
    if (!from.connections) from.connections = [];
    from.connections.push(connection);
    this.emitPluginEvent("sceneChanged", from.id);
    this.queueSave();
    return connection;
  }

  removeSceneConnection(sceneId: string, connectionId: string): void {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    if (!scene?.connections) return;
    scene.connections = scene.connections.filter((connection) => connection.id !== connectionId);
    this.emitPluginEvent("sceneChanged", scene.id);
    this.queueSave();
  }

  validateScenes(): SceneManagerIssue[] {
    const issues: SceneManagerIssue[] = [];
    const names = new Map<string, number>();
    for (const scene of this.project.scenes) names.set(scene.name, (names.get(scene.name) ?? 0) + 1);
    if (!this.project.scenes.some((item) => item.id === this.project.mainSceneId)) {
      issues.push({ level: "error", sceneId: this.activeSceneId, message: "Nenhuma cena principal válida definida." });
    }
    for (const scene of this.project.scenes) {
      if ((names.get(scene.name) ?? 0) > 1) issues.push({ level: "warn", sceneId: scene.id, message: `Nome duplicado: ${scene.name}.` });
      if (!scene.nodes.some((node) => node.type === "root")) issues.push({ level: "error", sceneId: scene.id, message: "A cena não possui nó raiz." });
      for (const dependencyId of scene.dependencies ?? []) {
        if (dependencyId === scene.id) issues.push({ level: "error", sceneId: scene.id, message: "A cena depende de si mesma." });
        else if (!this.project.scenes.some((item) => item.id === dependencyId)) issues.push({ level: "error", sceneId: scene.id, message: "Dependência aponta para uma cena inexistente." });
      }
      if (this.sceneHasDependencyCycle(scene.id)) issues.push({ level: "error", sceneId: scene.id, message: "Ciclo de dependências detectado." });
      for (const connection of scene.connections ?? []) {
        if (connection.toSceneId === scene.id) issues.push({ level: "error", sceneId: scene.id, message: "Conexão aponta para a própria cena." });
        else if (!this.project.scenes.some((item) => item.id === connection.toSceneId)) issues.push({ level: "error", sceneId: scene.id, message: "Conexão aponta para uma cena inexistente." });
      }
      if (scene.transition && (scene.transition.duration < 0 || scene.transition.duration > 10)) {
        issues.push({ level: "warn", sceneId: scene.id, message: "Duração de transição fora do intervalo recomendado (0–10s)." });
      }
    }
    return issues;
  }

  private sceneHasDependencyCycle(sceneId: string): boolean {
    const visit = (id: string, path: Set<string>): boolean => {
      if (path.has(id)) return true;
      const scene = this.project.scenes.find((item) => item.id === id);
      if (!scene?.dependencies?.length) return false;
      const nextPath = new Set(path).add(id);
      return scene.dependencies.some((next) => visit(next, nextPath));
    };
    return visit(sceneId, new Set());
  }

  instantiateScene(sourceId: string, targetId = this.activeSceneId, offset: [number, number, number] = [0, 0, 0]): string | null {
    const source = this.project.scenes.find((scene) => scene.id === sourceId);
    const target = this.project.scenes.find((scene) => scene.id === targetId);
    if (!source || !target) return null;
    if (target.id !== this.activeSceneId) this.setActiveScene(target.id);
    const targetRoot = target.nodes.find((node) => node.type === "root");
    if (!targetRoot) return null;
    const instanceId = uid();
    const sourceNodes = source.nodes.filter((node) => node.type !== "root");
    const mapping = new Map(sourceNodes.map((node) => [node.id, uid()]));
    const instance: NodeData = {
      id: instanceId,
      name: this.uniqueName(`${source.name} Instância`),
      type: "group",
      parentId: targetRoot.id,
      children: [],
      visible: true,
      transform: { position: [...offset], rotation: [0, 0, 0], scale: [1, 1, 1] },
      scripts: [],
    };
    const clones = sourceNodes.map((node) => {
      const copy = clone(node);
      copy.id = mapping.get(node.id)!;
      copy.parentId = node.parentId && mapping.has(node.parentId) ? mapping.get(node.parentId)! : instanceId;
      copy.children = node.children.map((child) => mapping.get(child)).filter((value): value is string => Boolean(value));
      copy.scripts = node.scripts.map((script) => ({ ...script }));
      if (copy.parentId === instanceId) {
        copy.transform.position = [
          copy.transform.position[0] + offset[0],
          copy.transform.position[1] + offset[1],
          copy.transform.position[2] + offset[2],
        ];
      }
      return copy;
    });
    instance.children = clones.filter((node) => node.parentId === instanceId).map((node) => node.id);
    target.nodes.push(instance, ...clones);
    targetRoot.children.push(instance.id);
    this.buildScene();
    this.selectNode(instanceId);
    this.callbacks.onTree?.(this.getTree());
    this.emitPluginEvent("sceneChanged", target.id);
    this.queueSave();
    this.log(`Cena ${source.name} instanciada em ${target.name}`, "info");
    return instanceId;
  }

  getLoadedSceneInstances(): LoadedSceneInstance[] {
    return Array.from(this.loadedSceneInstances.values()).map((instance) => ({
      id: instance.id,
      sceneId: instance.sceneId,
      name: instance.name,
      workspace: instance.workspace,
    }));
  }

  loadSceneMode(sceneId: string): string | null {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    if (!scene) return null;
    if (scene.loadMode === "additive") return this.loadSceneAdditive(sceneId);
    this.setScene(sceneId);
    return null;
  }

  loadSceneAdditive(sceneId: string): string | null {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    if (!scene) return null;
    const instanceId = uid();
    const group = new THREE.Group();
    group.name = `${scene.name} [${instanceId.slice(0, 4)}]`;
    group.userData.sceneInstanceId = instanceId;
    group.userData.sceneId = scene.id;
    const nodeIds: string[] = [];
    const objects = new Map<string, THREE.Object3D>();
    const root = scene.nodes.find((node) => node.type === "root");
    const entries = scene.nodes
      .filter((node) => node.type !== "root")
      .map((data) => {
        const runtimeData = clone(data);
        runtimeData.id = `${instanceId}:${data.id}`;
        const object = this.createRuntimeObject(runtimeData, instanceId);
        objects.set(data.id, object);
        nodeIds.push(runtimeData.id);
        return { data, object };
      });
    for (const { data, object } of entries) {
      const parent = data.parentId ? objects.get(data.parentId) : undefined;
      (parent ?? group).add(object);
      this.applyNodeTransform(object, data);
      object.visible = data.visible;
    }
    if (!root) group.add(new THREE.Group());
    const targetScene = scene.workspace === "2d" ? this.scene2D : this.scene3D;
    targetScene.add(group);
    this.loadedSceneInstances.set(instanceId, { id: instanceId, sceneId: scene.id, name: scene.name, workspace: scene.workspace, group, nodeIds });
    this.emitPluginEvent("sceneChanged", scene.id);
    this.log(`Cena carregada em modo aditivo: ${scene.name}`, "info");
    return instanceId;
  }

  unloadSceneInstance(instanceId: string): boolean {
    const instance = this.loadedSceneInstances.get(instanceId);
    if (!instance) return false;
    instance.group.parent?.remove(instance.group);
    this.disposeObjectTree(instance.group);
    instance.nodeIds.forEach((id) => this.particleStates.delete(id));
    this.loadedSceneInstances.delete(instanceId);
    this.autoLoadedSceneIds.delete(instanceId);
    this.emitPluginEvent("sceneChanged", instance.sceneId);
    this.log(`Cena descarregada: ${instance.name}`, "info");
    return true;
  }

  unloadScenesOf(sceneId: string): number {
    let count = 0;
    for (const [instanceId, instance] of this.loadedSceneInstances) {
      if (instance.sceneId === sceneId && this.unloadSceneInstance(instanceId)) count += 1;
    }
    return count;
  }

  private createRuntimeObject(data: NodeData, instanceId: string): THREE.Object3D {
    if (data.type === "mesh" && data.mesh) {
      const material = this.buildMaterial(data.mesh.materialId);
      if (data.mesh.primitive === "model") {
        const group = new THREE.Group();
        const baseMaterial = data.mesh.materialId ? material : null;
        if (data.mesh.modelAssetId) this.loadRuntimeModel(group, data.mesh.modelAssetId, baseMaterial, data.mesh.partTextures);
        return group;
      }
      const geometry = this.geometryFor(data.mesh.primitive);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = data.mesh.castShadow;
      mesh.receiveShadow = data.mesh.receiveShadow;
      if (data.mesh.primitive !== "plane" && !material.transparent) this.addOutline(mesh, geometry, this.getMaterialAsset(data.mesh.materialId));
      return mesh;
    }
    if (data.type === "sprite" && data.sprite) {
      const material = this.buildMaterial(data.sprite.materialId, true);
      const mesh = new THREE.Mesh(this.geometryFor("plane"), material);
      mesh.scale.set(data.sprite.width, data.sprite.height, 1);
      const group = new THREE.Group();
      group.add(mesh);
      return group;
    }
    if (data.type === "light" && data.light) return this.createRuntimeLight(data.light);
    if (data.type === "camera" && data.camera) return this.createCamera(data);
    if (data.type === "particles" && data.particles) {
      const runtime = { ...data, id: `${instanceId}:${data.id}` };
      return this.createParticles(runtime);
    }
    return new THREE.Group();
  }

  private createRuntimeLight(component: LightComponent): THREE.Light {
    const color = new THREE.Color(component.color);
    if (component.kind === "ambient") return new THREE.AmbientLight(color, component.intensity);
    if (component.kind === "point") {
      const light = new THREE.PointLight(color, component.intensity, component.range, component.decay);
      light.castShadow = component.castShadow;
      this.applyShadowSettings(light, component);
      return light;
    }
    if (component.kind === "spot") {
      const light = new THREE.SpotLight(color, component.intensity, component.range, component.angle, component.penumbra, component.decay);
      light.castShadow = component.castShadow;
      this.applyShadowSettings(light, component);
      light.add(light.target);
      return light;
    }
    const light = new THREE.DirectionalLight(color, component.intensity);
    light.castShadow = component.castShadow;
    this.applyShadowSettings(light, component);
    light.add(light.target);
    return light;
  }

  private loadRuntimeModel(
    target: THREE.Group,
    assetId: string,
    baseMaterial: THREE.Material | null = null,
    partTextures?: Record<string, string>,
  ): void {
    const asset = this.project.assets.models.find((item) => item.id === assetId);
    if (!asset) return;
    this.loadModelAsset(asset).then((gltf) => {
      const scene = cloneSkeleton(gltf.scene) as THREE.Group;
      this.markModelParts(scene);
      this.prepareModelMaterials(scene);
      if (baseMaterial) {
        scene.traverse((child) => {
          if (child instanceof THREE.Mesh) child.material = baseMaterial;
        });
      }
      this.applyModelPartTextures(scene, partTextures);
      const holder = new THREE.Group();
      holder.add(scene);
      target.add(holder);
    }).catch(() => this.log(`Falha ao carregar modelo ${asset.name}`, "error"));
  }

  private loadStartupScenes(): void {
    for (const scene of this.project.scenes) {
      if (scene.id === this.activeSceneId || !scene.loadOnStart) continue;
      if (this.getLoadedSceneInstances().some((instance) => instance.sceneId === scene.id)) continue;
      const instanceId = this.loadSceneAdditive(scene.id);
      if (instanceId) this.autoLoadedSceneIds.add(instanceId);
    }
  }

  private unloadAutoLoadedScenes(): void {
    for (const instanceId of Array.from(this.autoLoadedSceneIds)) this.unloadSceneInstance(instanceId);
    this.autoLoadedSceneIds.clear();
  }

  async transitionToScene(id: string, override?: SceneTransition): Promise<boolean> {
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene) return false;
    const transition = override ?? scene.transition ?? DEFAULT_SCENE_TRANSITION;
    if (transition.type === "none" || transition.duration <= 0) {
      this.setScene(id);
      return true;
    }
    const token = ++this.transitionToken;
    this.transitionOverlay?.remove();
    const overlay = document.createElement("div");
    overlay.style.cssText = `position:fixed;inset:0;z-index:10000;pointer-events:none;background:${transition.color};opacity:0;transition:opacity ${transition.duration * 500}ms ease;`;
    document.body.appendChild(overlay);
    this.transitionOverlay = overlay;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    overlay.style.opacity = "1";
    await new Promise<void>((resolve) => window.setTimeout(resolve, transition.duration * 500));
    if (token !== this.transitionToken) return false;
    this.setScene(id);
    overlay.style.opacity = "0";
    await new Promise<void>((resolve) => window.setTimeout(resolve, transition.duration * 500));
    if (token === this.transitionToken) {
      overlay.remove();
      this.transitionOverlay = null;
    }
    return true;
  }

  exportScene(id: string): void {
    const scene = this.project.scenes.find((item) => item.id === id);
    if (!scene) return;
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${scene.name.replace(/[^\w-]+/g, "_") || "cena"}.scene.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    this.log(`Cena exportada: ${scene.name}`, "info");
  }

  async importScene(file: File): Promise<string | null> {
    try {
      const scene = JSON.parse(await readFileAsText(file)) as SceneData;
      if (!scene || !scene.workspace || !Array.isArray(scene.nodes) || !scene.settings) throw new Error("Cena inválida");
      const nodeIds = new Map(scene.nodes.map((node) => [node.id, uid()]));
      scene.id = uid();
      scene.name = this.uniqueSceneName(scene.name || "Cena Importada");
      scene.nodes = scene.nodes.map((node) => ({
        ...node,
        id: nodeIds.get(node.id) ?? uid(),
        parentId: node.parentId ? nodeIds.get(node.parentId) ?? null : null,
        children: node.children.map((child) => nodeIds.get(child)).filter((value): value is string => Boolean(value)),
        scripts: node.scripts?.map((script) => ({ ...script })) ?? [],
      }));
      scene.clips = (scene.clips ?? []).map((clip) => ({
        ...clip,
        id: uid(),
        tracks: clip.tracks.map((track) => ({ ...track, id: uid(), nodeId: nodeIds.get(track.nodeId) ?? track.nodeId, keys: track.keys.map((key) => ({ ...key, id: uid() })) })),
      }));
      scene.folderId = scene.folderId ?? null;
      scene.description = scene.description ?? "";
      scene.tags = scene.tags ?? [];
      scene.loadMode = scene.loadMode ?? "single";
      scene.loadOnStart = scene.loadOnStart ?? false;
      scene.order = this.project.scenes.length;
      scene.dependencies = [];
      scene.connections = [];
      scene.transition = scene.transition ?? { ...DEFAULT_SCENE_TRANSITION };
      this.project.scenes.push(scene);
      this.setActiveScene(scene.id);
      this.queueSave();
      this.log(`Cena importada: ${scene.name}`, "info");
      return scene.id;
    } catch (error) {
      this.log(`Falha ao importar cena: ${(error as Error).message}`, "error");
      return null;
    }
  }

  // ---------------------------------------------------------------- plugins

  getPlugins(): PluginView[] {
    return this.project.plugins.map((record) => {
      const runtime = this.pluginRuntimes.get(record.id);
      const commands: PluginCommandInfo[] = runtime
        ? Array.from(runtime.commands.entries()).map(([id, command]) => ({ id, label: command.label, description: command.description }))
        : [];
      return {
        ...clone(record),
        active: Boolean(runtime && !runtime.error),
        error: runtime?.error ?? null,
        commands,
      };
    });
  }

  installPlugin(input: {
    name: string;
    version?: string;
    author?: string;
    description?: string;
    apiVersion?: string;
    source: string;
    enabled?: boolean;
  }): string | null {
    const name = input.name.trim();
    const source = input.source.trim();
    if (!name || !source) {
      this.log("Plugin inválido: nome e código são obrigatórios", "warn");
      return null;
    }
    const record: PluginRecord = {
      id: `plugin_${uid()}`,
      name,
      version: input.version?.trim() || "1.0.0",
      author: input.author?.trim() || "Desconhecido",
      description: input.description?.trim() || "",
      apiVersion: input.apiVersion?.trim() || "1",
      enabled: input.enabled ?? true,
      source,
      installedAt: Date.now(),
    };
    this.project.plugins.push(record);
    this.emitPluginEvent("pluginsChanged", record.id);
    this.queueSave();
    this.log(`Plugin instalado: ${record.name}`, "info");
    if (record.enabled) this.activatePlugin(record.id);
    return record.id;
  }

  removePlugin(id: string): boolean {
    const record = this.project.plugins.find((plugin) => plugin.id === id);
    if (!record) return false;
    this.deactivatePlugin(id, false);
    this.project.plugins = this.project.plugins.filter((plugin) => plugin.id !== id);
    this.emitPluginEvent("pluginsChanged", id);
    this.queueSave();
    this.log(`Plugin removido: ${record.name}`, "info");
    return true;
  }

  setPluginEnabled(id: string, enabled: boolean): boolean {
    const record = this.project.plugins.find((plugin) => plugin.id === id);
    if (!record) return false;
    record.enabled = enabled;
    if (enabled) this.activatePlugin(id);
    else this.deactivatePlugin(id, false);
    this.emitPluginEvent("pluginsChanged", id);
    this.queueSave();
    return true;
  }

  activatePlugin(id: string): boolean {
    const record = this.project.plugins.find((plugin) => plugin.id === id);
    if (!record) return false;
    const existing = this.pluginRuntimes.get(id);
    if (existing && !existing.error) return true;
    if (existing) this.pluginRuntimes.delete(id);
    const runtime: PluginRuntime = {
      api: null as unknown as PluginApi,
      module: {},
      commands: new Map(),
      handlers: new Map(),
      error: null,
    };
    const api = this.createPluginApi(record, runtime);
    runtime.api = api;
    try {
      const factory = new Function(
        "api",
        `"use strict";\n${record.source}\n; return typeof plugin !== "undefined" ? plugin : (typeof module !== "undefined" && module.exports ? module.exports : null);`,
      );
      const loaded = factory(api) as PluginModule | null;
      if (!loaded || typeof loaded !== "object") throw new Error("O plugin precisa expor um objeto plugin ou module.exports.");
      runtime.module = loaded;
      this.pluginRuntimes.set(id, runtime);
      if (typeof loaded.onLoad === "function") loaded.onLoad(api);
      record.enabled = true;
      this.log(`Plugin ativado: ${record.name}`, "info");
      this.emitPluginEvent("pluginsChanged", id);
      this.queueSave();
      return true;
    } catch (error) {
      runtime.error = (error as Error).message;
      this.pluginRuntimes.set(id, runtime);
      record.enabled = false;
      this.log(`Falha ao ativar ${record.name}: ${runtime.error}`, "error");
      this.emitPluginEvent("pluginsChanged", id);
      this.queueSave();
      return false;
    }
  }

  deactivatePlugin(id: string, persist = true): boolean {
    const runtime = this.pluginRuntimes.get(id);
    if (!runtime) return false;
    try {
      if (typeof runtime.module.onUnload === "function") runtime.module.onUnload(runtime.api);
    } catch (error) {
      this.log(`Erro ao descarregar plugin: ${(error as Error).message}`, "error");
    }
    this.pluginRuntimes.delete(id);
    const record = this.project.plugins.find((plugin) => plugin.id === id);
    if (record && persist) record.enabled = false;
    if (persist) {
      this.emitPluginEvent("pluginsChanged", id);
      this.queueSave();
    }
    return true;
  }

  updatePluginSource(id: string, source: string): boolean {
    const record = this.project.plugins.find((plugin) => plugin.id === id);
    if (!record || !source.trim()) return false;
    const wasEnabled = record.enabled;
    this.deactivatePlugin(id, false);
    record.source = source;
    this.queueSave();
    if (wasEnabled) return this.activatePlugin(id);
    this.emitPluginEvent("pluginsChanged", id);
    return true;
  }

  runPluginCommand(pluginId: string, commandId: string): boolean {
    const runtime = this.pluginRuntimes.get(pluginId);
    const command = runtime?.commands.get(commandId);
    if (!runtime || !command) return false;
    try {
      command.handler(runtime.api);
      return true;
    } catch (error) {
      runtime.error = (error as Error).message;
      this.log(`Erro no comando ${command.label}: ${runtime.error}`, "error");
      this.emitPluginEvent("pluginsChanged", pluginId);
      return false;
    }
  }

  private activateEnabledPlugins(): void {
    for (const record of this.project.plugins) {
      if (record.enabled) this.activatePlugin(record.id);
    }
  }

  private updatePlugins(delta: number): void {
    this.pluginDelta = delta;
    for (const [id, runtime] of this.pluginRuntimes) {
      if (runtime.error || typeof runtime.module.onUpdate !== "function") continue;
      try {
        runtime.module.onUpdate(runtime.api, delta);
      } catch (error) {
        runtime.error = (error as Error).message;
        this.log(`Erro no plugin ${this.project.plugins.find((plugin) => plugin.id === id)?.name ?? id}: ${runtime.error}`, "error");
        this.emitPluginEvent("pluginsChanged", id);
      }
    }
  }

  private emitPluginEvent(event: string, ...args: unknown[]): void {
    for (const runtime of this.pluginRuntimes.values()) {
      if (runtime.error) continue;
      const handlers = runtime.handlers.get(event);
      handlers?.forEach((handler) => {
        try {
          handler(...args);
        } catch (error) {
          runtime.error = (error as Error).message;
          this.log(`Erro em evento ${event}: ${runtime.error}`, "error");
        }
      });
      const hook = runtime.module[`on${event.charAt(0).toUpperCase()}${event.slice(1)}`];
      if (typeof hook === "function") {
        try {
          (hook as (...values: unknown[]) => void)(...args);
        } catch (error) {
          runtime.error = (error as Error).message;
          this.log(`Erro no hook ${event}: ${runtime.error}`, "error");
        }
      }
    }
  }

  private createPluginApi(record: PluginRecord, runtime: PluginRuntime): PluginApi {
    const engine = this;
    return {
      log: (message, level = "info") => engine.log(`[${record.name}] ${message}`, level),
      notify: (message) => engine.log(`[${record.name}] ${message}`, "info"),
      scene: {
        active: () => {
          const scene = engine.activeScene;
          return scene ? { id: scene.id, name: scene.name, workspace: scene.workspace } : null;
        },
        list: () => engine.project.scenes.map((scene) => ({ id: scene.id, name: scene.name, workspace: scene.workspace, main: scene.id === engine.project.mainSceneId })),
        create: (workspace, name) => engine.createScene(workspace, name),
        setActive: (id) => engine.setScene(id),
        load: (id) => engine.loadSceneAdditive(id),
        unload: (instanceId) => engine.unloadSceneInstance(instanceId),
        transition: (id) => engine.transitionToScene(id),
        main: (id) => engine.setMainScene(id),
        findNode: (name) => {
          const node = engine.activeScene.nodes.find((item) => item.name === name);
          return node ? clone(node) : null;
        },
        nodes: () => clone(engine.activeScene.nodes),
        addPrimitive: (primitive) => engine.addPrimitive(primitive),
        addLight: (kind) => engine.addLight(kind),
        addCamera: () => engine.addCamera(),
        removeNode: (id) => engine.removeNode(id),
        selectNode: (id) => engine.selectNode(id),
        setMaterial: (nodeId, materialId) => engine.setNodeMaterial(nodeId, materialId),
        updateTransform: (id, patch) => engine.updateTransform(id, patch),
      },
      material: {
        list: () => engine.project.assets.materials.map((material) => ({ id: material.id, name: material.name, kind: material.kind })),
        create: (name) => engine.createMaterial(name),
        update: (id, patch) => engine.updateMaterialAsset(id, patch),
        apply: (nodeId, materialId) => engine.setNodeMaterial(nodeId, materialId),
      },
      commands: {
        register: (label, handler, description = "") => {
          const commandId = `command_${uid()}`;
          runtime.commands.set(commandId, { label, description, handler });
          return commandId;
        },
      },
      on: (event, handler) => {
        const handlers = runtime.handlers.get(event) ?? new Set();
        handlers.add(handler);
        runtime.handlers.set(event, handlers);
        return () => handlers.delete(handler);
      },
      get time() {
        return engine.playTime;
      },
      get delta() {
        return engine.pluginDelta;
      },
    };
  }

  // -------------------------------------------------------------------- play

  play(): void {
    if (this.playing) return;
    this.previewPlaying = false;
    this.playing = true;
    this.paused = false;
    this.playTime = 0;
    this.inputs.clear();
    this.pressed.clear();
    this.buildScene();
    this.loadStartupScenes();
    this.transform.detach();
    this.records.forEach((record) => this.removeHelper(record));
    this.buildPhysics();
    this.startScripts();
    this.startAudio();
    this.startPlayer();
    this.startAnimationTree();
    const activeCamera = this.getActiveCameraNode();
    if (!activeCamera) this.log("Nenhuma câmera ativa: a câmera do editor será usada", "warn");
    this.log(`Executando ${this.activeScene.name}`, "info");
    this.callbacks.onPlay?.(true);
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
  }

  togglePause(): void {
    if (!this.playing) return;
    this.paused = !this.paused;
    this.log(this.paused ? "Jogo pausado" : "Jogo retomado", "info");
    this.callbacks.onPlay?.(true);
  }

  stop(): void {
    if (!this.playing) {
      this.previewPlaying = false;
      this.previewTree = false;
      this.animationTreeRuntime = null;
      this.buildScene();
      this.callbacks.onPlay?.(false);
      return;
    }
    this.playing = false;
    this.paused = false;
    this.inputs.clear();
    this.pressed.clear();
    this.lookDragging = false;
    this.player = null;
    this.playerNodeId = null;
    this.animationTreeRuntime = null;
    this.previewTree = false;
    this.stopAudio();
    this.physics?.dispose();
    this.physics = null;
    this.scriptInstances = [];
    this.unloadAutoLoadedScenes();
    this.buildScene();
    this.callbacks.onSelection?.(this.getSelection());
    this.callbacks.onPlay?.(false);
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.log("Execução parada", "info");
  }

  setVirtualInput(code: string, pressed: boolean): void {
    if (pressed) {
      this.inputs.add(code);
      this.pressed.add(code);
    } else {
      this.inputs.delete(code);
    }
  }

  lookBy(deltaX: number, deltaY: number): void {
    this.player?.applyLook(deltaX, deltaY);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getPlayTime(): number {
    return this.playTime;
  }

  private buildPhysics(): void {
    const settings = this.activeScene.settings;
    if (!settings.physicsEnabled) {
      this.log("Física desativada para esta cena", "info");
      this.physics = null;
      return;
    }
    this.physics = new PhysicsSystem(
      this.activeScene.workspace,
      this.scene,
      settings.gravity,
      settings.physicsIterations,
      settings.physicsDebug,
      (a, b) => this.log(`Colisão: ${a} × ${b}`, "info"),
    );
    let count = 0;
    for (const data of this.activeScene.nodes) {
      if (!data.body?.enabled) continue;
      const record = this.records.get(data.id);
      if (!record) continue;
      const bounds = this.nodeBounds(data, record.object);
      this.physics.add({
        id: data.id,
        name: data.name,
        workspace: this.activeScene.workspace,
        object: record.object,
        type: data.body.type,
        shape: data.body.shape,
        mass: data.body.mass,
        friction: data.body.friction,
        restitution: data.body.restitution,
        gravityScale: data.body.gravityScale,
        linearDamping: data.body.linearDamping,
        angularDamping: data.body.angularDamping,
        offsetY: data.body.offsetY,
        debug: data.body.debug,
        size: bounds.size,
        center: bounds.center,
      });
      count += 1;
    }
    this.log(`Física iniciada com ${count} corpo(s)`, "info");
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
  }

  private schedulePhysicsRebuild(): void {
    if (!this.playing || !this.activeScene.settings.physicsEnabled) return;
    window.clearTimeout(this.physicsRebuildTimer);
    this.physicsRebuildTimer = window.setTimeout(() => {
      if (!this.playing) return;
      this.physics?.dispose();
      this.physics = null;
      this.buildPhysics();
    }, 200);
  }

  private nodeBounds(
    data: NodeData,
    object: THREE.Object3D,
  ): { size: [number, number, number]; center: [number, number, number] } {
    if (data.sprite) {
      return {
        size: [
          Math.max(0.05, data.sprite.width * Math.abs(data.transform.scale[0])),
          Math.max(0.05, data.sprite.height * Math.abs(data.transform.scale[1])),
          0.2,
        ],
        center: [0, 0, 0],
      };
    }
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty() && data.mesh?.primitive === "model") {
      const model = this.project.assets.models.find((item) => item.id === data.mesh?.modelAssetId);
      if (model?.bounds) {
        const scale = data.transform.scale;
        const size = [
          Math.abs(model.bounds.max[0] - model.bounds.min[0]) * Math.abs(scale[0]),
          Math.abs(model.bounds.max[1] - model.bounds.min[1]) * Math.abs(scale[1]),
          Math.abs(model.bounds.max[2] - model.bounds.min[2]) * Math.abs(scale[2]),
        ] as [number, number, number];
        const center = [
          ((model.bounds.max[0] + model.bounds.min[0]) / 2) * scale[0],
          ((model.bounds.max[1] + model.bounds.min[1]) / 2) * scale[1],
          ((model.bounds.max[2] + model.bounds.min[2]) / 2) * scale[2],
        ] as [number, number, number];
        return { size, center };
      }
    }
    if (box.isEmpty()) return { size: [0.5, 0.5, 0.5], center: [0, 0, 0] };
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    object.worldToLocal(center);
    return {
      size: [Math.max(0.1, size.x), Math.max(0.1, size.y), Math.max(0.1, size.z)],
      center: [center.x, center.y, center.z],
    };
  }

  private countBodies(): number {
    return this.activeScene.nodes.filter((node) => node.body?.enabled).length;
  }

  getPhysicsInfo(): PhysicsInfo {
    if (this.physics) {
      return { bodies: this.physics.getBodies(), collisions: this.physics.collisions };
    }
    return {
      bodies: this.activeScene.nodes
        .filter((node) => node.body?.enabled)
        .map((node) => ({
          nodeId: node.id,
          name: node.name,
          type: node.body!.type,
          shape: node.body!.shape,
        })),
      collisions: 0,
    };
  }

  setPhysicsDebug(enabled: boolean): void {
    this.activeScene.settings.physicsDebug = enabled;
    this.physics?.setDebug(enabled);
    this.callbacks.onSceneSettings?.(clone(this.activeScene.settings));
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.queueSave();
  }

  // ----------------------------------------------------------------- scripts

  private startScripts(): void {
    for (const data of this.activeScene.nodes) {
      const record = this.records.get(data.id);
      if (!record) continue;
      for (const ref of data.scripts) {
        if (!ref.enabled) continue;
        const asset = this.project.assets.scripts.find((script) => script.id === ref.assetId);
        if (!asset) continue;
        const error = this.validateScript(asset.code);
        if (error) {
          asset.compileError = error;
          this.log(`Script ${asset.name}: ${error}`, "error");
          this.callbacks.onAssets?.(this.getAssets());
          continue;
        }
        asset.compileError = null;
        const api = this.createScriptApi(data.id, record.object);
        try {
          const factory = new Function("api", `"use strict";\n${asset.code}`);
          const instance = factory(api) as { start?: (api: ScriptApi) => void; update?: (api: ScriptApi, delta: number) => void } | void;
          const script: ScriptInstance = {
            nodeId: data.id,
            assetId: asset.id,
            api,
            start: instance?.start?.bind(instance),
            update: instance?.update?.bind(instance),
          };
          this.scriptInstances.push(script);
          script.start?.(api);
          this.log(`Script ${asset.name} iniciado em ${data.name}`, "info");
        } catch (scriptError) {
          this.log(`Erro ao iniciar ${asset.name}: ${(scriptError as Error).message}`, "error");
        }
      }
    }
    this.callbacks.onAssets?.(this.getAssets());
  }

  private createScriptApi(nodeId: string, object: THREE.Object3D): ScriptApi {
    const data = this.activeScene.nodes.find((node) => node.id === nodeId);
    const engine = this;
    const record = this.records.get(nodeId);
    const makeNode = (nodeData: NodeData | undefined, target: THREE.Object3D): ScriptApi["node"] => ({
      id: nodeData?.id ?? nodeId,
      name: nodeData?.name ?? nodeId,
      get position() {
        return [target.position.x, target.position.y, target.position.z] as [number, number, number];
      },
      get rotation() {
        return [target.rotation.x / DEG, target.rotation.y / DEG, target.rotation.z / DEG] as [
          number,
          number,
          number,
        ];
      },
      get scale() {
        return [target.scale.x, target.scale.y, target.scale.z] as [number, number, number];
      },
      get visible() {
        return target.visible;
      },
      setPosition: (x, y, z) => target.position.set(x, y, z),
      setRotation: (x, y, z) => target.rotation.set(x * DEG, y * DEG, z * DEG),
      setScale: (x, y, z) => target.scale.set(x, y, z),
      translate: (x, y, z) => {
        target.position.x += x;
        target.position.y += y;
        target.position.z += z;
      },
      setVisible: (visible) => {
        target.visible = visible;
      },
      lookAt: (x, y, z) => target.lookAt(x, y, z),
    });
    return {
      node: makeNode(data, object),
      input: {
        isDown: (code) => this.inputs.has(code),
        justPressed: (code) => this.pressed.has(code),
        axis: (negative, positive) => (this.inputs.has(positive) ? 1 : 0) - (this.inputs.has(negative) ? 1 : 0),
      },
      scene: {
        find: (name) => {
          const found = this.activeScene.nodes.find((node) => node.name === name);
          return found ? { id: found.id, name: found.name } : null;
        },
        get: (nameOrId) => {
          const found = this.activeScene.nodes.find((node) => node.id === nameOrId || node.name === nameOrId);
          const foundRecord = found ? this.records.get(found.id) : null;
          return found && foundRecord ? makeNode(found, foundRecord.object) : null;
        },
        nodeCount: () => this.activeScene.nodes.length,
        spawn: (primitive, position) => {
          const id = engine.addPrimitive(primitive);
          if (position) engine.updateTransform(id, { position });
          return id;
        },
      },
      atmosphere: {
        get timeOfDay() {
          return engine.activeScene.settings.sky.timeOfDay;
        },
        setTime: (hours) => {
          engine.activeScene.settings.sky.timeOfDay = ((hours % 24) + 24) % 24;
          engine.applyAtmosphereScene(engine.scene, engine.activeScene.settings);
          engine.callbacks.onSceneSettings?.(engine.getSceneSettings());
          engine.queueSave();
        },
        setWeather: (mode, intensity) => {
          engine.activeScene.settings.weather.mode = mode;
          if (intensity !== undefined) engine.activeScene.settings.weather.intensity = Math.min(1.5, Math.max(0, intensity));
          engine.applyAtmosphereScene(engine.scene, engine.activeScene.settings);
          engine.callbacks.onSceneSettings?.(engine.getSceneSettings());
          engine.queueSave();
        },
        setSky: (patch) => {
          Object.assign(engine.activeScene.settings.sky, patch);
          engine.applyAtmosphereScene(engine.scene, engine.activeScene.settings);
          engine.callbacks.onSceneSettings?.(engine.getSceneSettings());
          engine.queueSave();
        },
        setClouds: (patch) => {
          Object.assign(engine.activeScene.settings.sky, patch);
          engine.applyAtmosphereScene(engine.scene, engine.activeScene.settings);
          engine.callbacks.onSceneSettings?.(engine.getSceneSettings());
          engine.queueSave();
        },
      },
      animation: {
        get clips() {
          return Array.from(record?.modelActions?.keys() ?? []);
        },
        playModel: (clip) => {
          if (!record?.modelActions?.has(clip)) return false;
          engine.setModelClip(nodeId, clip);
          return true;
        },
        stopModel: () => engine.setModelClip(nodeId, null),
      },
      time: 0,
      delta: 0,
      log: (message) => this.log(`[${data?.name ?? "script"}] ${message}`, "info"),
    };
  }

  private validateScript(code: string): string | null {
    try {
      new Function("api", code);
      return null;
    } catch (error) {
      return (error as Error).message;
    }
  }

  // ------------------------------------------------------------------- audio

  private startAudio(): void {
    for (const data of this.activeScene.nodes) {
      if (data.type !== "audio" || !data.audio?.assetId) continue;
      const asset = this.project.assets.audio.find((item) => item.id === data.audio?.assetId);
      if (!asset) continue;
      const audio = new THREE.Audio(this.audioListener);
      audio.setVolume(data.audio.volume);
      audio.setLoop(data.audio.loop);
      this.audioObjects.push(audio);
      new THREE.AudioLoader().load(
        asset.dataUrl,
        (buffer) => {
          audio.setBuffer(buffer);
          if (data.audio?.autoplay) {
            try {
              audio.play();
            } catch (error) {
              this.log(`Falha ao tocar áudio: ${(error as Error).message}`, "error");
            }
          }
        },
        undefined,
        () => this.log(`Falha ao carregar áudio ${asset.name}`, "error"),
      );
    }
  }

  private stopAudio(): void {
    this.audioObjects.forEach((audio) => {
      if (audio.isPlaying) audio.stop();
      audio.disconnect();
    });
    this.audioObjects = [];
  }

  // ----------------------------------------------------------------- setting

  getSceneSettings(): SceneSettings {
    return clone(this.activeScene.settings);
  }

  setSceneSettings(patch: Partial<SceneSettings>): void {
    this.beginEdit();
    Object.assign(this.activeScene.settings, patch);
    const settings = this.activeScene.settings;
    normalizeAtmosphere(settings);
    const scene = this.scene;
    this.applyAtmosphereScene(scene, settings);
    if (this.sceneAmbient) {
      this.sceneAmbient.color.set(settings.ambientColor);
      this.sceneAmbient.intensity = settings.ambientIntensity;
    }
    this.grid3D.mesh.visible = settings.gridVisible && this.getWorkspace() === "3d";
    this.grid2D.visible = settings.gridVisible && this.getWorkspace() === "2d";
    this.syncReferencePlane();
    this.rebuild2DGrid(settings.gridSize, settings.gridDivisions);
    if (this.physics) {
      this.physics.setGravity(settings.gravity);
      this.physics.setDebug(settings.physicsDebug);
    }
    if (patch.cameraPreview && !this.getActiveCameraNode()) {
      this.log("Nenhuma câmera ativa para prévia", "warn");
    }
    this.syncSkybox();
    this.applySkyboxTransform();
    this.callbacks.onSceneSettings?.(clone(settings));
    this.queueSave();
  }

  getRenderSettings(): RenderSettings {
    return clone(this.project.render);
  }

  setRenderSettings(patch: Partial<RenderSettings>): void {
    Object.assign(this.project.render, patch);
    this.applyRenderSettings(this.project.render);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          material.needsUpdate = true;
        });
      }
    });
    this.resize();
    this.callbacks.onRenderSettings?.(clone(this.project.render));
    this.queueSave();
  }

  getStats(): Stats {
    return {
      fps: 0,
      cpu: 0,
      frame: 0,
      triangles: this.renderer.info.render.triangles,
      calls: this.renderer.info.render.calls,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      bodies: this.physics?.entries.size ?? this.countBodies(),
      nodes: this.activeScene.nodes.length,
    };
  }

  captureThumbnail(width = 640, height = 360): string | null {
    if (this.disposed || !this.canvas.width || !this.canvas.height) return null;
    const camera = this.getWorkspace() === "2d" ? this.editor2D : this.editor3D;
    const hidden: Array<{ object: THREE.Object3D; visible: boolean }> = [];
    const hide = (object: THREE.Object3D | null | undefined) => {
      if (!object) return;
      hidden.push({ object, visible: object.visible });
      object.visible = false;
    };
    hide(this.grid3D.mesh);
    hide(this.grid2D);
    hide(this.transformHelper);
    hide(this.editorGizmos);
    this.records.forEach((record) => hide(record.helper));
    const controls = this.getWorkspace() === "2d" ? this.controls2D : this.controls3D;
    const cameraState = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      zoom: camera instanceof THREE.OrthographicCamera ? camera.zoom : 1,
      target: controls.target.clone(),
    };
    const box = new THREE.Box3();
    this.records.forEach((record) => {
      if (!record.object.visible || record.data.type === "root" || record.data.type === "camera" || record.data.type === "light") return;
      const recordBox = new THREE.Box3().setFromObject(record.object);
      if (!recordBox.isEmpty()) box.union(recordBox);
    });
    if (!box.isEmpty()) {
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      if (camera instanceof THREE.OrthographicCamera) {
        this.editor2D.position.set(center.x, center.y, 20);
        this.editor2D.zoom = clamp(5 / Math.max(1, size.y, size.x * 0.5625), 0.2, 6);
        this.editor2D.updateProjectionMatrix();
        this.controls2D.target.set(center.x, center.y, 0);
      } else {
        const radius = Math.max(1, size.length() / 2);
        this.editor3D.position.copy(center).addScaledVector(new THREE.Vector3(1, 0.42, 1).normalize(), radius * 3.6 + 5);
        this.controls3D.target.copy(center);
        this.editor3D.lookAt(center);
      }
    }
    try {
      this.renderFrame(camera);
      const source = this.canvas;
      const target = document.createElement("canvas");
      target.width = width;
      target.height = height;
      const context = target.getContext("2d");
      if (!context) return null;
      const sourceAspect = source.width / source.height;
      const targetAspect = width / height;
      let sx = 0;
      let sy = 0;
      let sw = source.width;
      let sh = source.height;
      if (sourceAspect > targetAspect) {
        sw = source.height * targetAspect;
        sx = (source.width - sw) / 2;
      } else {
        sh = source.width / targetAspect;
        sy = (source.height - sh) / 2;
      }
      context.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);
      const data = target.toDataURL("image/jpeg", 0.72);
      return data.length > 160000 ? null : data;
    } catch {
      return null;
    } finally {
      hidden.forEach(({ object, visible }) => {
        object.visible = visible;
      });
      camera.position.copy(cameraState.position);
      camera.quaternion.copy(cameraState.quaternion);
      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = cameraState.zoom;
        camera.updateProjectionMatrix();
      }
      controls.target.copy(cameraState.target);
      controls.update();
      this.renderFrame(camera);
    }
  }

  getRendererName(): string {
    return this.renderer.capabilities.isWebGL2 ? "WebGL 2" : "WebGL 1";
  }


  // ------------------------------------------------------------------- nodes

  private rootId(): string {
    return this.activeScene.nodes.find((node) => node.type === "root")?.id ?? "";
  }

  private defaultParent(): string {
    const selected = this.activeScene.nodes.find((node) => node.id === this.selectedNodeId);
    if (selected && (selected.type === "group" || selected.type === "folder" || selected.type === "root")) return selected.id;
    return this.rootId();
  }

  private uniqueName(base: string): string {
    let name = base;
    let index = 2;
    while (this.activeScene.nodes.some((node) => node.name === name)) {
      name = `${base} ${index}`;
      index += 1;
    }
    return name;
  }

  private createBaseNode(type: NodeType, name: string): NodeData {
    const workspace = this.getWorkspace();
    return {
      id: uid(),
      name: this.uniqueName(name),
      type,
      parentId: this.defaultParent(),
      children: [],
      visible: true,
      transform: {
        position: type === "ui" || type === "folder" ? [0, 0, 0] : workspace === "2d" ? [0, 0, 0] : [0, 2, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      scripts: [],
    };
  }

  private firstMaterial(kind?: MaterialAsset["kind"]): string | null {
    const asset = this.project.assets.materials.find((material) => !kind || material.kind === kind);
    return asset?.id ?? this.project.assets.materials[0]?.id ?? null;
  }

  private commitNewNode(data: NodeData): string {
    this.pushHistory();
    this.activeScene.nodes.push(data);
    const parent = this.activeScene.nodes.find((node) => node.id === data.parentId);
    if (parent && !parent.children.includes(data.id)) parent.children.push(data.id);
    this.buildScene();
    this.selectedNodeId = data.id;
    this.selectNode(data.id);
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.log(`Criado: ${data.name}`, "info");
    this.queueSave();
    return data.id;
  }

  addPrimitive(primitive: PrimitiveKind): string {
    const data = this.createBaseNode("mesh", primitiveName(primitive));
    const groundY: Partial<Record<PrimitiveKind, number>> = {
      box: 0.5,
      sphere: 1,
      cylinder: 0.5,
      cone: 0.5,
      torus: 0.35,
      capsule: 1,
      octahedron: 1,
      terrain: 0,
    };
    data.transform.position[1] = groundY[primitive] ?? data.transform.position[1];
    data.mesh = {
      primitive,
      materialId: this.firstMaterial(),
      modelAssetId: null,
      castShadow: true,
      receiveShadow: true,
    };
    if (primitive === "terrain") data.terrain = { ...DEFAULT_TERRAIN };
    else data.body = { ...DEFAULT_BODY, enabled: true, type: "static", shape: primitive === "sphere" ? "sphere" : "box", mass: 0, debug: false };
    return this.commitNewNode(data);
  }

  addGroup(): string {
    return this.commitNewNode(this.createBaseNode("group", "Grupo"));
  }

  addFolder(): string {
    return this.commitNewNode(this.createBaseNode("folder", "Pasta"));
  }

  addUI(kind: UIKind): string {
    if (kind === "camera2d") return this.addCamera2D();
    const definition = UI_RESOURCES.find((item) => item.kind === kind);
    const data = this.createBaseNode("ui", definition?.label ?? "UI");
    data.ui = createUIComponent(kind);
    const count = this.activeScene.nodes.filter((node) => node.ui).length;
    data.transform.position = [((count % 4) - 1.5) * 260, (Math.floor(count / 4) - 1) * 190, 0];
    return this.commitNewNode(data);
  }

  addCamera2D(): string {
    const data = this.createBaseNode("camera", "Câmera 2D");
    data.camera = { ...DEFAULT_CAMERA, projection: "orthographic", orthoSize: 11, active: !this.getActiveCameraNode() };
    data.transform.position = [0, 0, 12];
    return this.commitNewNode(data);
  }

  groupNodes(ids: string[], asFolder = false): string | null {
    const valid = ids.filter((id) => {
      const node = this.activeScene.nodes.find((item) => item.id === id);
      return Boolean(node && node.type !== "root");
    });
    if (valid.length === 0) return null;
    const selected = new Set(valid);
    const roots = valid.filter((id) => {
      let cursor = this.activeScene.nodes.find((node) => node.id === id)?.parentId ?? null;
      while (cursor) {
        if (selected.has(cursor)) return false;
        cursor = this.activeScene.nodes.find((node) => node.id === cursor)?.parentId ?? null;
      }
      return true;
    });
    if (roots.length === 0) return null;
    const first = this.activeScene.nodes.find((node) => node.id === roots[0]);
    if (!first) return null;
    this.pushHistory();
    const parentId = first.parentId ?? this.rootId();
    const parent = this.activeScene.nodes.find((node) => node.id === parentId);
    const group = this.createBaseNode(asFolder ? "folder" : "group", asFolder ? "Pasta" : "Grupo");
    group.parentId = parentId;
    group.transform.position = [0, 0, 0];
    this.activeScene.nodes.push(group);
    if (parent) parent.children.push(group.id);
    for (const id of roots) {
      const node = this.activeScene.nodes.find((item) => item.id === id);
      if (!node) continue;
      const oldParent = this.activeScene.nodes.find((item) => item.id === node.parentId);
      if (oldParent) oldParent.children = oldParent.children.filter((child) => child !== id);
      node.parentId = group.id;
      group.children.push(id);
    }
    this.buildScene();
    this.selectedNodeId = group.id;
    this.selectNode(group.id);
    this.callbacks.onTree?.(this.getTree());
    this.log(`${asFolder ? "Pasta" : "Grupo"} criado com ${roots.length} nó(s)`, "info");
    this.queueSave();
    return group.id;
  }

  moveNodes(ids: string[], parentId: string): void {
    const parent = this.activeScene.nodes.find((node) => node.id === parentId);
    if (!parent || (parent.type !== "group" && parent.type !== "folder" && parent.type !== "root")) return;
    const valid = ids.filter((id) => id !== parentId && this.activeScene.nodes.some((node) => node.id === id && node.type !== "root"));
    if (valid.length === 0) return;
    this.pushHistory();
    for (const id of valid) {
      const node = this.activeScene.nodes.find((item) => item.id === id);
      if (!node) continue;
      let cursor: NodeData | undefined = parent;
      let cycle = false;
      while (cursor) {
        if (cursor.id === node.id) { cycle = true; break; }
        cursor = cursor.parentId ? this.activeScene.nodes.find((item) => item.id === cursor?.parentId) : undefined;
      }
      if (cycle) continue;
      const oldParent = this.activeScene.nodes.find((item) => item.id === node.parentId);
      if (oldParent) oldParent.children = oldParent.children.filter((child) => child !== id);
      if (!parent.children.includes(id)) parent.children.push(id);
      node.parentId = parent.id;
    }
    this.buildScene();
    this.callbacks.onTree?.(this.getTree());
    this.queueSave();
  }

  addLight(kind: LightKind = "directional"): string {
    const data = this.createBaseNode("light", kind === "point" ? "Luz Pontual" : kind === "spot" ? "Holofote" : "Luz Direcional");
    data.light = { ...DEFAULT_LIGHT, kind };
    data.transform.position = this.getWorkspace() === "2d" ? [0, 0, 8] : [6, 10, 6];
    return this.commitNewNode(data);
  }

  addCamera(): string {
    const data = this.createBaseNode("camera", "Câmera");
    const workspace = this.getWorkspace();
    data.camera = {
      ...DEFAULT_CAMERA,
      projection: workspace === "2d" ? "orthographic" : "perspective",
      active: !this.getActiveCameraNode(),
    };
    data.transform.position = workspace === "2d" ? [0, 0, 12] : [0, 4, 12];
    return this.commitNewNode(data);
  }

  addSprite(): string {
    const data = this.createBaseNode("sprite", "Sprite");
    data.sprite = { ...DEFAULT_SPRITE, materialId: this.firstMaterial() };
    return this.commitNewNode(data);
  }

  addAudioNode(): string {
    const data = this.createBaseNode("audio", "Áudio");
    data.audio = { assetId: null, volume: 1, loop: false, autoplay: true };
    return this.commitNewNode(data);
  }

  addParticles(): string {
    const data = this.createBaseNode("particles", "Partículas");
    data.particles = { ...DEFAULT_PARTICLES };
    return this.commitNewNode(data);
  }

  addModelNode(modelAssetId: string): string {
    const asset = this.project.assets.models.find((item) => item.id === modelAssetId);
    const data = this.createBaseNode("mesh", asset?.name ?? "Modelo");
    data.transform.position[1] = 0;
    data.mesh = {
      primitive: "model",
      materialId: null,
      modelAssetId,
      castShadow: true,
      receiveShadow: true,
    };
    data.body = { ...DEFAULT_BODY, enabled: true, type: "static", shape: "box", mass: 0, debug: false };
    data.scripts = (asset?.scripts ?? []).map((assetId) => ({ assetId, enabled: true }));
    return this.commitNewNode(data);
  }

  removeNode(id: string): boolean {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data || data.type === "root") return false;
    this.pushHistory();
    const ids = new Set<string>([data.id]);
    const collect = (nodeId: string) => {
      const node = this.activeScene.nodes.find((item) => item.id === nodeId);
      node?.children.forEach((child) => {
        ids.add(child);
        collect(child);
      });
    };
    collect(data.id);
    this.activeScene.nodes = this.activeScene.nodes.filter((node) => !ids.has(node.id));
    const parent = this.activeScene.nodes.find((node) => node.id === data.parentId);
    if (parent) parent.children = parent.children.filter((child) => child !== data.id);
    if (this.selectedNodeId && ids.has(this.selectedNodeId)) this.selectedNodeId = parent?.id ?? null;
    this.buildScene();
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.emitPluginEvent("sceneChanged", this.activeSceneId);
    this.log(`Excluído: ${data.name}`, "info");
    this.queueSave();
    return true;
  }

  deleteSelectedNode(): void {
    if (!this.selectedNodeId) return;
    const data = this.activeScene.nodes.find((node) => node.id === this.selectedNodeId);
    if (!data || data.type === "root") {
      this.log("A cena raiz não pode ser excluída", "warn");
      return;
    }
    this.pushHistory();
    const ids = new Set<string>([data.id]);
    const collect = (id: string) => {
      const node = this.activeScene.nodes.find((item) => item.id === id);
      node?.children.forEach((child) => {
        ids.add(child);
        collect(child);
      });
    };
    collect(data.id);
    this.activeScene.nodes = this.activeScene.nodes.filter((node) => !ids.has(node.id));
    const parent = this.activeScene.nodes.find((node) => node.id === data.parentId);
    if (parent) parent.children = parent.children.filter((child) => child !== data.id);
    this.selectedNodeId = parent?.id ?? null;
    this.buildScene();
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.log(`Excluído: ${data.name}`, "info");
    this.queueSave();
  }

  duplicateSelectedNode(): void {
    if (!this.selectedNodeId) return;
    const source = this.activeScene.nodes.find((node) => node.id === this.selectedNodeId);
    if (!source || source.type === "root") return;
    this.pushHistory();
    const ids = new Set<string>();
    const collect = (id: string) => {
      ids.add(id);
      this.activeScene.nodes.find((node) => node.id === id)?.children.forEach(collect);
    };
    collect(source.id);
    const mapping = new Map<string, string>();
    ids.forEach((id) => mapping.set(id, uid()));
    const clones: NodeData[] = [];
    for (const id of ids) {
      const original = this.activeScene.nodes.find((node) => node.id === id);
      if (!original) continue;
      const copy = clone(original);
      copy.id = mapping.get(id)!;
      copy.children = original.children.map((child) => mapping.get(child)!).filter(Boolean);
      copy.parentId = mapping.get(original.parentId ?? "") ?? original.parentId;
      copy.name = original.id === source.id ? this.uniqueName(`${source.name} Cópia`) : original.name;
      clones.push(copy);
    }
    this.activeScene.nodes.push(...clones);
    const parent = this.activeScene.nodes.find((node) => node.id === source.parentId);
    if (parent) parent.children.push(mapping.get(source.id)!);
    this.buildScene();
    this.selectedNodeId = mapping.get(source.id)!;
    this.selectNode(this.selectedNodeId);
    this.callbacks.onTree?.(this.getTree());
    this.log(`Duplicado: ${source.name}`, "info");
    this.queueSave();
  }

  reparentNode(nodeId: string, parentId: string): void {
    const node = this.activeScene.nodes.find((item) => item.id === nodeId);
    const parent = this.activeScene.nodes.find((item) => item.id === parentId);
    if (!node || !parent || node.type === "root" || node.id === parent.id) return;
    if (parent.type !== "group" && parent.type !== "folder" && parent.type !== "root") return;
    let cursor: NodeData | undefined = parent;
    while (cursor?.parentId) {
      if (cursor.parentId === node.id) {
        this.log("Não é possível mover um nó para dentro de um descendente", "warn");
        return;
      }
      cursor = this.activeScene.nodes.find((item) => item.id === cursor?.parentId);
    }
    this.pushHistory();
    const oldParent = this.activeScene.nodes.find((item) => item.id === node.parentId);
    if (oldParent) oldParent.children = oldParent.children.filter((child) => child !== node.id);
    parent.children.push(node.id);
    node.parentId = parent.id;
    this.buildScene();
    this.selectNode(node.id);
    this.callbacks.onTree?.(this.getTree());
    this.queueSave();
  }

  renameNode(id: string, name: string): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    const clean = name.trim();
    if (!clean) return;
    this.beginEdit();
    data.name = clean;
    const record = this.records.get(id);
    if (record) record.object.name = clean;
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  setNodeVisible(id: string, visible: boolean): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.visible = visible;
    const record = this.records.get(id);
    if (record) record.object.visible = visible;
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateTransform(
    id: string,
    transform: Partial<NodeData["transform"]>,
  ): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.transform = {
      position: transform.position ?? data.transform.position,
      rotation: transform.rotation ?? data.transform.rotation,
      scale: transform.scale ?? data.transform.scale,
    };
    const record = this.records.get(id);
    if (record) this.applyNodeTransform(record.object, data);
    this.callbacks.onTransform?.(clone(data));
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateMesh(id: string, patch: Partial<MeshComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.mesh) return;
    this.beginEdit();
    const previous = { ...data.mesh };
    data.mesh = { ...data.mesh, ...patch };
    if (data.mesh.primitive !== previous.primitive || data.mesh.modelAssetId !== previous.modelAssetId) {
      data.mesh.partTextures = undefined;
      if (data.mesh.primitive === "terrain" && !data.terrain) data.terrain = { ...DEFAULT_TERRAIN };
      this.rebuildNodeObject(id);
    } else if (data.mesh.modelClip !== previous.modelClip && data.mesh.primitive === "model") {
      this.setModelClip(id, data.mesh.modelClip ?? null);
    } else if (data.mesh.materialId !== previous.materialId) {
      this.refreshNodeMaterial(id);
    } else {
      const mesh = this.findMesh(this.records.get(id)?.object);
      if (mesh) {
        mesh.castShadow = data.mesh.castShadow;
        mesh.receiveShadow = data.mesh.receiveShadow;
      }
    }
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateLight(id: string, patch: Partial<LightComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.light) return;
    this.beginEdit();
    const previousKind = data.light.kind;
    data.light = { ...data.light, ...patch };
    if (data.light.kind !== previousKind) {
      this.rebuildNodeObject(id);
    } else {
      const light = this.records.get(id)?.object;
      if (light instanceof THREE.Light) {
        light.color.set(data.light.color);
        light.intensity = data.light.intensity;
        if (light instanceof THREE.PointLight || light instanceof THREE.SpotLight) {
          light.distance = data.light.range;
          light.decay = data.light.decay;
        }
        if (light instanceof THREE.SpotLight) {
          light.angle = data.light.angle;
          light.penumbra = data.light.penumbra;
        }
        light.castShadow = data.light.castShadow;
        this.applyShadowSettings(light, data.light);
        const shadow = (light as THREE.DirectionalLight).shadow;
        if (shadow?.map) shadow.map.dispose();
        if (shadow) shadow.map = null;
      }
    }
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateCamera(id: string, patch: Partial<CameraComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.camera) return;
    this.beginEdit();
    const previousProjection = data.camera.projection;
    data.camera = { ...data.camera, ...patch };
    if (data.camera.active) {
      for (const node of this.activeScene.nodes) {
        if (node.id !== id && node.camera) node.camera.active = false;
      }
    }
    if (data.camera.projection !== previousProjection) {
      this.rebuildNodeObject(id);
    } else {
      const camera = this.records.get(id)?.object;
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = data.camera.fov;
        camera.near = data.camera.near;
        camera.far = data.camera.far;
        camera.updateProjectionMatrix();
      } else if (camera instanceof THREE.OrthographicCamera) {
        this.updateOrthoCamera(camera, data.camera);
      }
    }
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateSprite(id: string, patch: Partial<SpriteComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.sprite) return;
    this.beginEdit();
    const previous = { ...data.sprite };
    data.sprite = { ...data.sprite, ...patch };
    const mesh = this.findMesh(this.records.get(id)?.object);
    if (mesh) {
      mesh.scale.set(data.sprite.width, data.sprite.height, 1);
      mesh.castShadow = data.sprite.castShadow;
      mesh.receiveShadow = data.sprite.receiveShadow;
    }
    if (
      data.sprite.materialId !== previous.materialId ||
      data.sprite.flipX !== previous.flipX ||
      data.sprite.flipY !== previous.flipY
    ) {
      this.refreshNodeMaterial(id);
    }
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateTerrain(id: string, patch: Partial<TerrainComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.terrain = { ...DEFAULT_TERRAIN, ...data.terrain, ...patch };
    data.terrain.size = clamp(data.terrain.size, 2, 5000);
    data.terrain.segments = Math.round(clamp(data.terrain.segments, 4, 256));
    data.terrain.height = clamp(data.terrain.height, 0, 500);
    data.terrain.roughness = clamp(data.terrain.roughness, 0, 1);
    if (data.mesh) data.mesh.primitive = "terrain";
    this.rebuildNodeObject(id);
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  private terrainGeometry(terrain: TerrainComponent): THREE.BufferGeometry {
    const size = Math.max(2, terrain.size);
    const segments = Math.max(4, Math.min(256, Math.round(terrain.segments)));
    const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.getAttribute("position");
    const seed = terrain.seed;
    const roughness = Math.max(0.05, terrain.roughness);
    const noise = (x: number, z: number): number => {
      const hash = (ix: number, iz: number) => {
        const value = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453;
        return value - Math.floor(value);
      };
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = x - ix;
      const fz = z - iz;
      const sx = fx * fx * (3 - 2 * fx);
      const sz = fz * fz * (3 - 2 * fz);
      const a = hash(ix, iz);
      const b = hash(ix + 1, iz);
      const c = hash(ix, iz + 1);
      const d = hash(ix + 1, iz + 1);
      return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sz;
    };
    const fbm = (x: number, z: number): number => {
      let value = 0;
      let amplitude = 1;
      let frequency = 1;
      let total = 0;
      for (let octave = 0; octave < 4; octave += 1) {
        value += noise(x * frequency, z * frequency) * amplitude;
        total += amplitude;
        amplitude *= roughness;
        frequency *= 2.05;
      }
      return value / Math.max(0.0001, total);
    };
    const sculpted = terrain.heights;
    const hasSculpt = Array.isArray(sculpted) && sculpted.length === position.count;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const z = position.getZ(index);
      const height = hasSculpt
        ? Number(sculpted[index]) || 0
        : (fbm(x * 0.09, z * 0.09) - 0.5) * terrain.height;
      position.setY(index, height);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }

  setTerrainBrush(config: TerrainBrushConfig | null): void {
    this.terrainBrush = config
      ? {
          mode: config.mode,
          radius: clamp(config.radius, 0.5, 200),
          strength: clamp(config.strength, 0.01, 1),
        }
      : null;
    this.terrainStrokeActive = false;
    if (!this.terrainBrush) {
      this.setTerrainCursorVisible(false);
    }
    if (this.getWorkspace() === "3d") this.controls3D.enabled = !this.terrainBrush;
  }

  getTerrainBrush(): TerrainBrushConfig | null {
    return this.terrainBrush ? { ...this.terrainBrush } : null;
  }

  clearTerrainSculpt(id: string): boolean {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.terrain || !data.terrain.heights) return false;
    this.beginEdit();
    delete data.terrain.heights;
    this.rebuildNodeObject(id);
    this.queueSave();
    return true;
  }

  private setTerrainCursorVisible(visible: boolean): void {
    if (!this.terrainCursor) return;
    this.terrainCursor.visible = visible;
  }

  private ensureTerrainCursor(): THREE.Mesh {
    if (this.terrainCursor) return this.terrainCursor;
    const geometry = new THREE.RingGeometry(0.94, 1, 64);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: "#ff7a45",
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const cursor = new THREE.Mesh(geometry, material);
    cursor.renderOrder = 9999;
    cursor.visible = false;
    cursor.userData.editorOnly = true;
    this.editorGizmos.add(cursor);
    this.terrainCursor = cursor;
    return cursor;
  }

  private pickTerrain(clientX: number, clientY: number): { mesh: THREE.Mesh; nodeId: string; point: THREE.Vector3 } | null {
    if (this.getWorkspace() !== "3d") return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.editorCamera);
    const meshes: THREE.Mesh[] = [];
    this.records.forEach((record) => {
      if (record.data.mesh?.primitive !== "terrain") return;
      record.object.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.userData.outline) meshes.push(child);
      });
    });
    if (meshes.length === 0) return null;
    const hits = this.raycaster.intersectObjects(meshes, false);
    const hit = hits[0];
    if (!hit) return null;
    let object: THREE.Object3D | null = hit.object;
    let nodeId: string | null = null;
    while (object && !nodeId) {
      if (typeof object.userData.nodeId === "string") nodeId = object.userData.nodeId;
      object = object.parent;
    }
    if (!nodeId) return null;
    return { mesh: hit.object as THREE.Mesh, nodeId, point: hit.point.clone() };
  }

  private hoverTerrain(clientX: number, clientY: number): void {
    if (!this.terrainBrush) return;
    const hit = this.pickTerrain(clientX, clientY);
    const cursor = this.ensureTerrainCursor();
    if (!hit) {
      cursor.visible = false;
      return;
    }
    cursor.position.copy(hit.point).add(new THREE.Vector3(0, 0.06, 0));
    cursor.scale.setScalar(this.terrainBrush.radius);
    cursor.visible = true;
  }

  sculptTerrainAt(clientX: number, clientY: number): boolean {
    if (!this.terrainBrush || this.playing) return false;
    const hit = this.pickTerrain(clientX, clientY);
    if (!hit) {
      this.setTerrainCursorVisible(false);
      return false;
    }
    const data = this.activeScene.nodes.find((node) => node.id === hit.nodeId);
    if (!data?.terrain) return false;
    const geometry = hit.mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    if (!position) return false;
    const local = hit.mesh.worldToLocal(hit.point.clone());
    const brush = this.terrainBrush;
    const radius = brush.radius;
    const strength = brush.strength;
    const grid = Math.round(Math.sqrt(position.count));
    const heights = new Float32Array(position.count);
    for (let index = 0; index < position.count; index += 1) heights[index] = position.getY(index);
    const targetY = local.y;
    const delta = strength * radius * 0.14;
    for (let index = 0; index < position.count; index += 1) {
      const dx = position.getX(index) - local.x;
      const dz = position.getZ(index) - local.z;
      const distance = Math.hypot(dx, dz);
      if (distance > radius) continue;
      const falloff = 1 - distance / radius;
      const weight = falloff * falloff * (3 - 2 * falloff);
      if (brush.mode === "raise") heights[index] += delta * weight;
      else if (brush.mode === "lower") heights[index] -= delta * weight;
      else if (brush.mode === "flatten") heights[index] += (targetY - heights[index]) * weight * strength * 0.45;
      else {
        const ix = index % grid;
        const iz = Math.floor(index / grid);
        let total = heights[index];
        let count = 1;
        if (ix > 0) { total += heights[index - 1]; count += 1; }
        if (ix < grid - 1) { total += heights[index + 1]; count += 1; }
        if (iz > 0) { total += heights[index - grid]; count += 1; }
        if (iz < grid - 1) { total += heights[index + grid]; count += 1; }
        heights[index] += (total / count - heights[index]) * weight * strength * 0.8;
      }
    }
    for (let index = 0; index < position.count; index += 1) position.setY(index, heights[index]);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    data.terrain.heights = Array.from(heights, (value) => Number(value.toFixed(4)));
    if (!this.terrainStrokeActive) {
      this.pushHistory();
      this.terrainStrokeActive = true;
    }
    this.queueSave();
    const cursor = this.ensureTerrainCursor();
    cursor.position.copy(hit.point).add(new THREE.Vector3(0, 0.06, 0));
    cursor.scale.setScalar(radius);
    cursor.visible = true;
    return true;
  }

  updatePlayer(id: string, patch: Partial<PlayerComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.player = { ...DEFAULT_PLAYER, ...data.player, ...patch };
    if (this.playing && this.player && this.playerNodeId === id) this.player.setConfig(data.player ?? DEFAULT_PLAYER);
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  addPlayer(): string {
    if (this.getWorkspace() !== "3d") {
      this.log("O jogador está disponível apenas em cenas 3D", "warn");
      return "";
    }
    this.pushHistory();
    const group = this.createBaseNode("group", "Jogador");
    group.transform.position = [0, 0, 0];
    group.player = { ...DEFAULT_PLAYER };
    this.activeScene.nodes.push(group);
    const parent = this.activeScene.nodes.find((node) => node.id === group.parentId);
    parent?.children.push(group.id);
    const body = this.createBaseNode("mesh", "Corpo");
    body.parentId = group.id;
    body.transform.position = [0, 1, 0];
    body.mesh = {
      primitive: "capsule",
      materialId: this.firstMaterial(),
      modelAssetId: null,
      castShadow: true,
      receiveShadow: true,
    };
    this.activeScene.nodes.push(body);
    group.children.push(body.id);
    this.buildScene();
    this.selectedNodeId = group.id;
    this.selectNode(group.id);
    this.callbacks.onTree?.(this.getTree());
    this.log("Jogador criado · clique em Executar e use WASD", "info");
    this.queueSave();
    return group.id;
  }

  getPlayerNodeId(): string | null {
    return this.playerNodeId;
  }

  updateBody(id: string, patch: Partial<BodyComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.body = { ...DEFAULT_BODY, ...data.body, ...patch };
    this.callbacks.onSelection?.(this.getSelection());
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    if (this.playing) this.log("Alterações de física valem ao reiniciar a execução", "warn");
    this.queueSave();
  }

  updateAudioComponent(id: string, patch: Partial<AudioComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.audio) return;
    this.beginEdit();
    data.audio = { ...data.audio, ...patch };
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateParticleComponent(id: string, patch: Partial<ParticleComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.particles) return;
    this.beginEdit();
    data.particles = { ...data.particles, ...patch };
    this.rebuildNodeObject(id);
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  updateUI(id: string, patch: Partial<UIComponent>): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data?.ui) return;
    this.beginEdit();
    data.ui = { ...data.ui, ...patch };
    this.callbacks.onTransform?.(clone(data));
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  setNodeMaterial(id: string, materialId: string | null): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (data?.mesh) this.updateMesh(id, { materialId });
    else if (data?.sprite) this.updateSprite(id, { materialId });
  }

  private pickAt(clientX: number, clientY: number): { nodeId: string; object: THREE.Object3D } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const camera = this.getWorkspace() === "2d" ? this.editor2D : this.editor3D;
    camera.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const objects: THREE.Object3D[] = [];
    const owners = new Map<THREE.Object3D, string>();
    this.records.forEach((record) => {
      if (!record.object.visible) return;
      objects.push(record.object);
      owners.set(record.object, record.data.id);
    });
    for (const hit of raycaster.intersectObjects(objects, true)) {
      let object: THREE.Object3D | null = hit.object;
      while (object) {
        const id = owners.get(object);
        if (id) return { nodeId: id, object: hit.object };
        object = object.parent;
      }
    }
    return null;
  }

  pickNodeAt(clientX: number, clientY: number): string | null {
    return this.pickAt(clientX, clientY)?.nodeId ?? null;
  }

  pickPartAt(clientX: number, clientY: number): { nodeId: string; partKey: string | null } | null {
    const hit = this.pickAt(clientX, clientY);
    if (!hit) return null;
    let object: THREE.Object3D | null = hit.object;
    while (object) {
      if (object instanceof THREE.Mesh && typeof object.userData.partKey === "string") {
        return { nodeId: hit.nodeId, partKey: object.userData.partKey };
      }
      object = object.parent;
    }
    return { nodeId: hit.nodeId, partKey: null };
  }

  applyTextureToNode(nodeId: string, textureId: string, partKey: string | null = null): boolean {
    const texture = this.project.assets.textures.find((item) => item.id === textureId);
    if (!texture) return false;
    const nodes = this.activeScene.nodes;
    let target = nodes.find((node) => node.id === nodeId);
    if (target && !target.mesh && !target.sprite) {
      const pending = [...target.children];
      while (pending.length > 0) {
        const child = nodes.find((node) => node.id === pending.shift());
        if (!child) continue;
        if (child.mesh || child.sprite) {
          target = child;
          break;
        }
        pending.push(...child.children);
      }
    }
    if (!target?.mesh && !target?.sprite) return false;
    const component = target.mesh ?? target.sprite;
    if (!component) return false;
    if (partKey && target.mesh?.primitive === "model") {
      let mesh: THREE.Mesh | null = null;
      this.records.get(target.id)?.object.traverse((child) => {
        if (!mesh && child instanceof THREE.Mesh && child.userData.partKey === partKey) mesh = child;
      });
      if (!mesh) return false;
      this.pushHistory();
      target.mesh.partTextures = { ...(target.mesh.partTextures ?? {}), [partKey]: textureId };
      this.applyTextureToMesh(mesh, textureId);
      this.selectNode(target.id);
      this.emitAssets();
      this.log(`Textura aplicada em ${target.name} (parte ${partKey})`, "info");
      this.queueSave();
      return true;
    }
    if (target.mesh) target.mesh.partTextures = undefined;
    const current = component.materialId
      ? this.project.assets.materials.find((material) => material.id === component.materialId) ?? null
      : null;
    const usage = current
      ? nodes.filter((node) => node.mesh?.materialId === current.id || node.sprite?.materialId === current.id).length
      : 0;
    this.pushHistory();
    if (!current || usage > 1) {
      const base = current ?? DEFAULT_MATERIAL;
      const material: MaterialAsset = {
        ...base,
        id: uid(),
        name: this.uniqueAssetName("materials", `${target.name} (textura)`),
        textureId,
        kind: base.kind === "shader" ? "pbr" : base.kind,
        shaderId: base.kind === "shader" ? null : base.shaderId,
      };
      this.project.assets.materials.push(material);
      if (target.mesh) target.mesh.materialId = material.id;
      else if (target.sprite) target.sprite.materialId = material.id;
      this.refreshNodeMaterial(target.id);
    } else {
      current.textureId = textureId;
      this.refreshMaterialUsage(current.id);
    }
    this.selectNode(target.id);
    this.emitAssets();
    this.log(`Textura aplicada em ${target.name}: ${texture.name}`, "info");
    this.queueSave();
    return true;
  }

  setModelScript(modelId: string, scriptId: string, attached: boolean): void {
    const model = this.project.assets.models.find((item) => item.id === modelId);
    const script = this.project.assets.scripts.find((item) => item.id === scriptId);
    if (!model || !script) return;
    this.pushHistory();
    const current = new Set(model.scripts ?? []);
    if (attached) current.add(scriptId);
    else current.delete(scriptId);
    model.scripts = Array.from(current);
    this.emitAssets();
    this.queueSave();
  }

  addScriptToNode(id: string, assetId: string): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data || data.scripts.some((ref) => ref.assetId === assetId)) return;
    this.beginEdit();
    data.scripts.push({ assetId, enabled: true });
    this.callbacks.onSelection?.(this.getSelection());
    this.log(`Script vinculado a ${data.name}`, "info");
    this.queueSave();
  }

  removeScriptFromNode(id: string, assetId: string): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    if (!data) return;
    this.beginEdit();
    data.scripts = data.scripts.filter((ref) => ref.assetId !== assetId);
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  toggleNodeScript(id: string, assetId: string, enabled: boolean): void {
    const data = this.activeScene.nodes.find((node) => node.id === id);
    const ref = data?.scripts.find((item) => item.assetId === assetId);
    if (!ref) return;
    this.beginEdit();
    ref.enabled = enabled;
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  private findMesh(object: THREE.Object3D | undefined): THREE.Mesh | null {
    if (!object) return null;
    if (object instanceof THREE.Mesh) return object;
    let found: THREE.Mesh | null = null;
    object.traverse((child) => {
      if (!found && child instanceof THREE.Mesh) found = child;
    });
    return found;
  }

  private markModelParts(root: THREE.Object3D): void {
    if (root instanceof THREE.Mesh) root.userData.partKey = "part/0";
    const walk = (object: THREE.Object3D, path: string) => {
      object.children.forEach((child, index) => {
        const childPath = `${path}/${index}`;
        if (child instanceof THREE.Mesh) child.userData.partKey = childPath;
        walk(child, childPath);
      });
    };
    walk(root, "part");
  }

  private disposePartMaterial(mesh: THREE.Mesh): void {
    const previous = mesh.userData.partMaterial as THREE.Material | THREE.Material[] | undefined;
    if (!previous) return;
    if (Array.isArray(previous)) previous.forEach((material) => material.dispose());
    else previous.dispose();
    delete mesh.userData.partMaterial;
  }

  private applyTextureToMesh(mesh: THREE.Mesh, textureId: string): void {
    const texture = this.getTexture(textureId, "srgb");
    if (!texture) return;
    const clone = (source: THREE.Material) => {
      const material = source.clone();
      if ("map" in material) (material as THREE.MeshStandardMaterial).map = texture;
      material.needsUpdate = true;
      return material;
    };
    this.disposePartMaterial(mesh);
    const next = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
    mesh.userData.partMaterial = next;
    mesh.material = next;
  }

  private applyModelPartTextures(root: THREE.Object3D, overrides?: Record<string, string>): void {
    if (!overrides) return;
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const partKey = typeof child.userData.partKey === "string" ? child.userData.partKey : "";
      const textureId = overrides[partKey];
      if (textureId) this.applyTextureToMesh(child, textureId);
    });
  }

  private refreshNodeMaterial(id: string): void {
    const record = this.records.get(id);
    if (!record) return;
    const data = record.data;
    if (!data.mesh && !data.sprite) return;
    const material = this.buildMaterial(
      data.mesh?.materialId ?? data.sprite?.materialId ?? null,
      Boolean(data.sprite),
    );
    if (record.material) record.material.dispose();
    record.material = material;
    const mesh = this.findMesh(record.object);
    if (mesh) {
      mesh.material = material;
      if (data.sprite) {
        mesh.scale.set(data.sprite.width, data.sprite.height, 1);
        if (data.sprite.flipX || data.sprite.flipY) this.applyFlip(mesh, data.sprite);
      }
    }
    if (data.mesh?.primitive === "model") {
      const overrides = data.mesh.partTextures ?? {};
      record.object.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const partKey = typeof child.userData.partKey === "string" ? child.userData.partKey : "";
        const textureId = overrides[partKey];
        if (textureId) {
          this.applyTextureToMesh(child, textureId);
        } else {
          this.disposePartMaterial(child);
          child.material = material;
        }
      });
    }
  }

  private rebuildNodeObject(id: string): void {
    const record = this.records.get(id);
    if (!record) return;
    const parent = record.object.parent;
    const children = [...record.object.children].filter(
      (child) => child.userData.nodeId && child.userData.nodeId !== id,
    );
    this.removeHelper(record);
    this.transform.detach();
    record.modelMixer?.stopAllAction();
    record.modelMixer?.uncacheRoot(record.object);
    record.modelMixer = undefined;
    record.modelActions = undefined;
    const next = this.createRecord(record.data);
    children.forEach((child) => next.object.add(child));
    if (parent) {
      parent.remove(record.object);
      parent.add(next.object);
    }
    next.object.userData.nodeId = id;
    next.object.visible = record.data.visible;
    this.applyNodeTransform(next.object, record.data);
    if (record.material) record.material.dispose();
    record.object = next.object;
    record.material = next.material;
    record.helper = null;
    if (this.selectedNodeId === id) this.selectNode(id, false);
    this.updateCameraProjections();
  }


  // ------------------------------------------------------------------ assets

  getAssets(): AssetCollection {
    return clone(this.project.assets);
  }

  getAsset<T>(kind: AssetKind, id: string): T | null {
    const asset = (this.project.assets[kind] as unknown[]).find(
      (item) => (item as { id: string }).id === id,
    );
    return asset ? (clone(asset) as T) : null;
  }

  getAssetFolders(): AssetFolder[] {
    return clone(this.project.assets.folders);
  }

  private uniqueFolderName(kind: AssetFolderKind, parentId: string | null, base: string): string {
    let name = base;
    let index = 2;
    while (this.project.assets.folders.some((folder) => folder.kind === kind && folder.parentId === parentId && folder.name === name)) {
      name = `${base} ${index}`;
      index += 1;
    }
    return name;
  }

  createAssetFolder(kind: AssetFolderKind, parentId: string | null = null, name = "Nova Pasta"): string {
    this.pushHistory();
    const parent = parentId ? this.project.assets.folders.find((folder) => folder.id === parentId) : null;
    const folder: AssetFolder = {
      id: uid(),
      name: this.uniqueFolderName(kind, parent ? parent.id : null, name),
      kind,
      parentId: parent ? parent.id : null,
    };
    this.project.assets.folders.push(folder);
    this.emitAssets();
    this.log(`Pasta criada: ${folder.name}`, "info");
    this.queueSave();
    return folder.id;
  }

  renameAssetFolder(id: string, name: string): void {
    const folder = this.project.assets.folders.find((item) => item.id === id);
    const clean = name.trim();
    if (!folder || !clean) return;
    this.beginEdit();
    folder.name = clean;
    this.emitAssets();
    this.queueSave();
  }

  moveAssetFolder(id: string, parentId: string | null): void {
    const folder = this.project.assets.folders.find((item) => item.id === id);
    const parent = parentId ? this.project.assets.folders.find((item) => item.id === parentId) : null;
    if (!folder || (parent && (parent.kind !== folder.kind || parent.id === folder.id))) return;
    let cursor = parent;
    while (cursor) {
      if (cursor.parentId === id) return;
      cursor = cursor.parentId ? this.project.assets.folders.find((item) => item.id === cursor?.parentId) : null;
    }
    this.beginEdit();
    folder.parentId = parent ? parent.id : null;
    this.emitAssets();
    this.queueSave();
  }

  deleteAssetFolder(id: string): void {
    const folder = this.project.assets.folders.find((item) => item.id === id);
    if (!folder) return;
    this.pushHistory();
    const parentId = folder.parentId;
    for (const child of this.project.assets.folders) {
      if (child.parentId === id) child.parentId = parentId;
    }
    for (const kind of ["textures", "materials", "shaders", "models", "scripts", "audio"] as AssetKind[]) {
      const list = this.project.assets[kind] as Array<{ folderId?: string | null }>;
      for (const asset of list) if (asset.folderId === id) asset.folderId = parentId;
    }
    for (const scene of this.project.scenes) if (scene.folderId === id) scene.folderId = parentId;
    for (const scene of this.project.scenes) {
      for (const clip of scene.clips) if (clip.folderId === id) clip.folderId = parentId;
    }
    this.project.assets.folders = this.project.assets.folders.filter((item) => item.id !== id);
    this.emitAssets();
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  moveAssetToFolder(kind: AssetKind, id: string, folderId: string | null): void {
    const list = this.project.assets[kind] as Array<{ id: string; folderId?: string | null }>;
    const asset = list.find((item) => item.id === id);
    if (!asset) return;
    const folder = folderId ? this.project.assets.folders.find((item) => item.id === folderId) : null;
    if (folder && folder.kind !== kind) return;
    this.beginEdit();
    asset.folderId = folder ? folder.id : null;
    this.emitAssets();
    this.queueSave();
  }

  moveSceneToFolder(sceneId: string, folderId: string | null): void {
    const scene = this.project.scenes.find((item) => item.id === sceneId);
    const folder = folderId ? this.project.assets.folders.find((item) => item.id === folderId) : null;
    if (!scene || (folder && folder.kind !== "scenes")) return;
    this.beginEdit();
    scene.folderId = folder ? folder.id : null;
    this.queueSave();
  }

  moveClipToFolder(clipId: string, folderId: string | null): void {
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    const folder = folderId ? this.project.assets.folders.find((item) => item.id === folderId) : null;
    if (!clip || (folder && folder.kind !== "animations")) return;
    this.beginEdit();
    clip.folderId = folder ? folder.id : null;
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  private uniqueAssetName(kind: AssetKind, base: string): string {
    const list = this.project.assets[kind] as unknown as Array<{ name: string }>;
    let name = base;
    let index = 2;
    while (list.some((asset) => asset.name === name)) {
      name = `${base} ${index}`;
      index += 1;
    }
    return name;
  }

  private emitAssets(): void {
    this.callbacks.onAssets?.(this.getAssets());
    if (this.selectedAsset) {
      const asset = this.getAsset<unknown>(this.selectedAsset.assetKind, this.selectedAsset.assetId);
      if (asset) this.callbacks.onSelection?.(this.getSelection());
    }
  }

  createMaterial(name = "Material"): string {
    this.pushHistory();
    const asset: MaterialAsset = {
      ...DEFAULT_MATERIAL,
      id: uid(),
      name: this.uniqueAssetName("materials", name),
      color: "#88b4ff",
    };
    (this.project.assets.materials as MaterialAsset[]).push(asset);
    this.emitAssets();
    this.selectAsset("materials", asset.id);
    this.log(`Material criado: ${asset.name}`, "info");
    this.queueSave();
    return asset.id;
  }

  updateMaterialAsset(id: string, patch: Partial<MaterialAsset>): void {
    this.beginEdit();
    const asset = this.project.assets.materials.find((item) => item.id === id);
    if (!asset) return;
    Object.assign(asset, patch);
    this.refreshMaterialUsage(id);
    this.emitAssets();
    this.queueSave();
  }

  deleteMaterial(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.materials.find((item) => item.id === id);
    if (!asset) return;
    this.project.assets.materials = this.project.assets.materials.filter((item) => item.id !== id);
    const fallback = this.firstMaterial();
    for (const node of this.activeScene.nodes) {
      if (node.mesh?.materialId === id) {
        node.mesh.materialId = fallback;
        this.refreshNodeMaterial(node.id);
      }
      if (node.sprite?.materialId === id) {
        node.sprite.materialId = fallback;
        this.refreshNodeMaterial(node.id);
      }
    }
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    this.emitAssets();
    this.log(`Material excluído: ${asset.name}`, "info");
    this.queueSave();
  }

  createTextureProcedural(
    kind: GeneratorKind,
    colorA: string,
    colorB: string,
    size = 256,
    name = "Textura",
  ): string {
    this.pushHistory();
    const generated = generateTexture(kind, colorA, colorB, size);
    const asset: TextureAsset = {
      id: uid(),
      name: this.uniqueAssetName("textures", name),
      dataUrl: generated.dataUrl,
      width: generated.width,
      height: generated.height,
      wrap: "repeat",
      filter: kind === "grid" || kind === "checker" ? "nearest" : "linear",
      repeatX: 1,
      repeatY: 1,
      generator: { kind, colorA, colorB, size },
    };
    this.project.assets.textures.push(asset);
    this.emitAssets();
    this.selectAsset("textures", asset.id);
    this.log(`Textura gerada: ${asset.name} (${asset.width}×${asset.height})`, "info");
    this.queueSave();
    return asset.id;
  }

  async importTexture(file: File): Promise<string | null> {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const size = await this.imageSize(dataUrl);
      const asset: TextureAsset = {
        id: uid(),
        name: this.uniqueAssetName("textures", file.name.replace(/\.[^.]+$/, "") || "Textura"),
        dataUrl,
        width: size.width,
        height: size.height,
        wrap: "repeat",
        filter: "linear",
        repeatX: 1,
        repeatY: 1,
        generator: null,
      };
      this.pushHistory();
      this.project.assets.textures.push(asset);
      this.emitAssets();
      this.selectAsset("textures", asset.id);
      this.log(`Textura importada: ${asset.name} (${asset.width}×${asset.height})`, "info");
      this.queueSave();
      return asset.id;
    } catch (error) {
      this.log(`Falha ao importar textura: ${(error as Error).message}`, "error");
      return null;
    }
  }

  updateTextureAsset(id: string, patch: Partial<TextureAsset>): void {
    this.beginEdit();
    const asset = this.project.assets.textures.find((item) => item.id === id);
    if (!asset) return;
    Object.assign(asset, patch);
    const cached = this.textureCache.get(id);
    if (cached) {
      cached.texture.dispose();
      this.textureCache.delete(id);
    }
    this.project.assets.materials
      .filter((material) => material.textureId === id)
      .forEach((material) => this.refreshMaterialUsage(material.id));
    this.project.assets.materials
      .filter((material) => material.shaderId)
      .forEach((material) => {
        const shader = this.project.assets.shaders.find((item) => item.id === material.shaderId);
        if (shader?.uniforms.some((uniform) => uniform.type === "texture" && uniform.value === id)) {
          this.refreshMaterialUsage(material.id);
        }
      });
    this.emitAssets();
    this.queueSave();
  }

  deleteTexture(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.textures.find((item) => item.id === id);
    if (!asset) return;
    this.project.assets.textures = this.project.assets.textures.filter((item) => item.id !== id);
    const cached = this.textureCache.get(id);
    if (cached) {
      cached.texture.dispose();
      this.textureCache.delete(id);
    }
    this.project.assets.materials.forEach((material) => {
      if (material.textureId === id) material.textureId = null;
      if (material.shaderId) {
        const shader = this.project.assets.shaders.find((item) => item.id === material.shaderId);
        shader?.uniforms.forEach((uniform) => {
          if (uniform.type === "texture" && uniform.value === id) uniform.value = "";
        });
      }
      this.refreshMaterialUsage(material.id);
    });
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    this.emitAssets();
    this.queueSave();
  }

  createShader(name = "Shader"): string {
    this.pushHistory();
    const asset: ShaderAsset = {
      id: uid(),
      name: this.uniqueAssetName("shaders", name),
      vertex: DEFAULT_SHADER_VERTEX,
      fragment: DEFAULT_SHADER_FRAGMENT,
      uniforms: [
        { name: "uTime", type: "float", value: 0 },
        { name: "uColor", type: "color", value: "#ffffff" },
      ],
      compileError: null,
    };
    this.project.assets.shaders.push(asset);
    this.emitAssets();
    this.selectAsset("shaders", asset.id);
    this.log(`Shader criado: ${asset.name}`, "info");
    this.queueSave();
    return asset.id;
  }

  updateShaderAsset(id: string, patch: Partial<ShaderAsset>): void {
    this.beginEdit();
    const asset = this.project.assets.shaders.find((item) => item.id === id);
    if (!asset) return;
    Object.assign(asset, patch);
    this.project.assets.materials
      .filter((material) => material.shaderId === id)
      .forEach((material) => this.refreshMaterialUsage(material.id));
    this.emitAssets();
    this.queueSave();
  }

  compileShader(id: string): void {
    const asset = this.project.assets.shaders.find((item) => item.id === id);
    if (!asset) return;
    const material = this.buildShaderMaterial(asset, null);
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    scene.add(mesh);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 2;
    const target = new THREE.WebGLRenderTarget(2, 2);
    const errors: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map((value) => String(value)).join(" "));
      originalError(...args);
    };
    const previousTarget = this.renderer.getRenderTarget();
    try {
      this.renderer.setRenderTarget(target);
      this.renderer.render(scene, camera);
    } catch (error) {
      errors.push((error as Error).message);
    } finally {
      this.renderer.setRenderTarget(previousTarget);
      console.error = originalError;
      target.dispose();
      mesh.geometry.dispose();
      material.dispose();
      this.shaderMaterials.delete(material);
    }
    const message = errors.join("\n").trim();
    asset.compileError = message ? message.slice(0, 1200) : null;
    this.emitAssets();
    if (asset.compileError) this.log(`Shader ${asset.name}: erro de compilação`, "error");
    else this.log(`Shader ${asset.name} compilado com sucesso`, "info");
    this.queueSave();
  }

  deleteShader(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.shaders.find((item) => item.id === id);
    if (!asset) return;
    this.project.assets.shaders = this.project.assets.shaders.filter((item) => item.id !== id);
    this.project.assets.materials.forEach((material) => {
      if (material.shaderId === id) material.shaderId = null;
      this.refreshMaterialUsage(material.id);
    });
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    this.emitAssets();
    this.queueSave();
  }

  createScript(name = "script.js", code = DEFAULT_SCRIPT): string {
    this.pushHistory();
    const asset: ScriptAsset = {
      id: uid(),
      name: this.uniqueAssetName("scripts", name),
      code,
      compileError: null,
    };
    this.project.assets.scripts.push(asset);
    this.emitAssets();
    this.selectAsset("scripts", asset.id);
    this.log(`Script criado: ${asset.name}`, "info");
    this.queueSave();
    return asset.id;
  }

  updateScriptAsset(id: string, patch: Partial<ScriptAsset>): void {
    this.beginEdit();
    const asset = this.project.assets.scripts.find((item) => item.id === id);
    if (!asset) return;
    Object.assign(asset, patch);
    if (patch.code !== undefined) asset.compileError = this.validateScript(asset.code);
    this.emitAssets();
    this.queueSave();
  }

  deleteScript(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.scripts.find((item) => item.id === id);
    if (!asset) return;
    this.project.assets.scripts = this.project.assets.scripts.filter((item) => item.id !== id);
    for (const node of this.activeScene.nodes) {
      node.scripts = node.scripts.filter((ref) => ref.assetId !== id);
    }
    for (const model of this.project.assets.models) {
      model.scripts = (model.scripts ?? []).filter((scriptId) => scriptId !== id);
    }
    this.scriptInstances = this.scriptInstances.filter((instance) => instance.assetId !== id);
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    this.emitAssets();
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
  }

  commitImportedModel(model: PreparedModel, addToScene = true): string {
    this.pushHistory();
    const asset = {
      id: uid(),
      name: this.uniqueAssetName("models", model.fileName.replace(/\.[^.]+$/, "") || "Modelo"),
      dataUrl: model.dataUrl,
      fileName: model.fileName,
      format: model.format,
      dimensions: model.dimensions,
      bounds: model.bounds,
      unitScale: model.unitScale,
      unitLabel: model.unitLabel,
      stats: model.stats,
      animations: model.animations,
    };
    this.project.assets.models.push(asset);
    this.emitAssets();
    const nodeId = addToScene ? this.addModelNode(asset.id) : null;
    if (!nodeId) this.selectAsset("models", asset.id);
    this.log(
      `Modelo importado: ${asset.name} (${model.format}, ${model.dimensions.map((value) => value.toFixed(2)).join(" × ")} m, ${model.unitLabel})`,
      "info",
    );
    this.queueSave();
    return nodeId ?? asset.id;
  }

  async importSkybox(files: File[]): Promise<void> {
    let prepared: PreparedModel | null = null;
    try {
      prepared = await (await import("./modelImport")).prepareModelFiles(files);
      const assetId = this.commitImportedModel(prepared, false);
      this.setSceneSettings({
        skybox: { ...this.activeScene.settings.skybox, enabled: true, modelAssetId: assetId },
      });
      this.log(`Skybox importado: ${prepared.fileName}`, "info");
    } catch (error) {
      this.log(`Falha ao importar skybox: ${(error as Error).message}`, "error");
    } finally {
      prepared?.dispose();
    }
  }

  async importModel(file: File): Promise<void> {
    let prepared: PreparedModel | null = null;
    try {
      prepared = await (await import("./modelImport")).prepareModelFiles([file]);
      this.commitImportedModel(prepared, false);
    } catch (error) {
      this.log(`Falha ao importar modelo: ${(error as Error).message}`, "error");
    } finally {
      prepared?.dispose();
    }
  }

  deleteModel(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.models.find((item) => item.id === id);
    if (!asset) return;
    this.modelCache.delete(id);
    this.project.assets.models = this.project.assets.models.filter((item) => item.id !== id);
    for (const node of this.activeScene.nodes) {
      if (node.mesh?.modelAssetId === id) {
        node.mesh.modelAssetId = null;
        this.rebuildNodeObject(node.id);
      }
    }
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    let skyboxCleared = false;
    for (const scene of this.project.scenes) {
      if (scene.settings.skybox?.modelAssetId !== id) continue;
      scene.settings.skybox.modelAssetId = null;
      scene.settings.skybox.enabled = false;
      if (scene.id === this.activeScene.id) skyboxCleared = true;
    }
    if (skyboxCleared) {
      this.clearSkybox();
      this.callbacks.onSceneSettings?.(clone(this.activeScene.settings));
    }
    this.emitAssets();
    this.queueSave();
  }

  async importAudio(file: File): Promise<void> {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const asset = {
        id: uid(),
        name: this.uniqueAssetName("audio", file.name.replace(/\.[^.]+$/, "") || "Áudio"),
        dataUrl,
        fileName: file.name,
      };
      this.pushHistory();
      this.project.assets.audio.push(asset);
      this.emitAssets();
      this.selectAsset("audio", asset.id);
      this.log(`Áudio importado: ${asset.name}`, "info");
      this.queueSave();
    } catch (error) {
      this.log(`Falha ao importar áudio: ${(error as Error).message}`, "error");
    }
  }

  deleteAudioAsset(id: string): void {
    this.pushHistory();
    const asset = this.project.assets.audio.find((item) => item.id === id);
    if (!asset) return;
    this.project.assets.audio = this.project.assets.audio.filter((item) => item.id !== id);
    for (const node of this.activeScene.nodes) {
      if (node.audio?.assetId === id) node.audio.assetId = null;
    }
    if (this.selectedAsset?.assetId === id) this.selectNode(null);
    this.emitAssets();
    this.queueSave();
  }

  private clearTextureCache(): void {
    this.textureCache.forEach((entry) => entry.texture.dispose());
    this.textureCache.clear();
  }

  private refreshMaterialUsage(materialId: string): void {
    this.records.forEach((record) => {
      if (record.data.mesh?.materialId === materialId || record.data.sprite?.materialId === materialId) {
        this.refreshNodeMaterial(record.data.id);
      }
    });
  }

  private imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => resolve({ width: 0, height: 0 });
      image.src = dataUrl;
    });
  }

  // --------------------------------------------------------------- animation

  getClips(): AnimationClip[] {
    return clone(this.activeScene.clips);
  }

  getAnimationTree(): AnimationTree | null {
    return this.activeScene.animationTree ? clone(this.activeScene.animationTree) : null;
  }

  private ensureAnimationTree(): AnimationTree {
    if (!this.activeScene.animationTree) this.activeScene.animationTree = clone(DEFAULT_ANIMATION_TREE);
    return this.activeScene.animationTree;
  }

  private uniqueAnimationTreeName(base: string, used: string[]): string {
    let name = base.trim() || "Estado";
    let index = 2;
    while (used.includes(name)) name = `${base.trim() || "Estado"} ${index++}`;
    return name;
  }

  updateAnimationTree(patch: Partial<Pick<AnimationTree, "enabled" | "startStateId">>): void {
    this.beginEdit();
    const tree = this.ensureAnimationTree();
    Object.assign(tree, patch);
    if (tree.startStateId && !tree.states.some((state) => state.id === tree.startStateId)) {
      tree.startStateId = tree.states[0]?.id ?? null;
    }
    this.queueSave();
  }

  addAnimationTreeState(clipId: string | null = null, name?: string): string | null {
    const clip = this.activeScene.clips.find((item) => item.id === clipId)
      ?? this.activeScene.clips.find((item) => item.id === this.previewClipId)
      ?? this.activeScene.clips[0];
    if (!clip) return null;
    this.beginEdit();
    const tree = this.ensureAnimationTree();
    const state: AnimationTreeState = {
      id: uid(),
      name: this.uniqueAnimationTreeName(name ?? clip.name, tree.states.map((item) => item.name)),
      clipId: clip.id,
      position: [40 + (tree.states.length % 4) * 190, 50 + Math.floor(tree.states.length / 4) * 130],
      speed: 1,
    };
    tree.states.push(state);
    if (!tree.startStateId) tree.startStateId = state.id;
    this.queueSave();
    return state.id;
  }

  updateAnimationTreeState(id: string, patch: Partial<Omit<AnimationTreeState, "id">>): void {
    const tree = this.activeScene.animationTree;
    const state = tree?.states.find((item) => item.id === id);
    if (!tree || !state) return;
    this.beginEdit();
    Object.assign(state, patch);
    state.speed = Math.max(0, state.speed);
    this.queueSave();
  }

  removeAnimationTreeState(id: string): void {
    const tree = this.activeScene.animationTree;
    if (!tree) return;
    this.beginEdit();
    tree.states = tree.states.filter((state) => state.id !== id);
    tree.transitions = tree.transitions.filter((transition) => transition.from !== id && transition.to !== id);
    if (tree.startStateId === id) tree.startStateId = tree.states[0]?.id ?? null;
    this.queueSave();
  }

  addAnimationTreeTransition(from: string, to: string): string | null {
    const tree = this.activeScene.animationTree;
    if (!tree || from === to || !tree.states.some((state) => state.id === from) || !tree.states.some((state) => state.id === to)) return null;
    const existing = tree.transitions.find((transition) => transition.from === from && transition.to === to);
    if (existing) return existing.id;
    this.beginEdit();
    const transition: AnimationTreeTransition = {
      id: uid(),
      from,
      to,
      duration: 0.25,
      condition: "auto",
      parameterId: tree.parameters.find((parameter) => parameter.type === "bool")?.id ?? null,
      compare: "==",
      value: true,
    };
    tree.transitions.push(transition);
    this.queueSave();
    return transition.id;
  }

  updateAnimationTreeTransition(id: string, patch: Partial<Omit<AnimationTreeTransition, "id">>): void {
    const tree = this.activeScene.animationTree;
    const transition = tree?.transitions.find((item) => item.id === id);
    if (!tree || !transition) return;
    this.beginEdit();
    Object.assign(transition, patch);
    transition.duration = Math.max(0, transition.duration);
    this.queueSave();
  }

  removeAnimationTreeTransition(id: string): void {
    const tree = this.activeScene.animationTree;
    if (!tree) return;
    this.beginEdit();
    tree.transitions = tree.transitions.filter((transition) => transition.id !== id);
    this.queueSave();
  }

  addAnimationTreeParameter(type: AnimationTreeParameterType = "bool", name?: string): string {
    this.beginEdit();
    const tree = this.ensureAnimationTree();
    const parameter: AnimationTreeParameter = {
      id: uid(),
      name: this.uniqueAnimationTreeName(name ?? (type === "float" ? "velocidade" : type === "trigger" ? "gatilho" : "condicao"), tree.parameters.map((item) => item.name)),
      type,
      value: type === "float" ? 0 : false,
    };
    tree.parameters.push(parameter);
    this.queueSave();
    return parameter.id;
  }

  updateAnimationTreeParameter(id: string, patch: Partial<Omit<AnimationTreeParameter, "id">>): void {
    const tree = this.activeScene.animationTree;
    const parameter = tree?.parameters.find((item) => item.id === id);
    if (!tree || !parameter) return;
    this.beginEdit();
    const oldName = parameter.name;
    Object.assign(parameter, patch);
    if (patch.name !== undefined) parameter.name = patch.name.trim() || oldName;
    if (patch.type !== undefined && parameter.type !== "float" && typeof parameter.value === "number") parameter.value = Boolean(parameter.value);
    if (patch.type === "float" && typeof parameter.value === "boolean") parameter.value = parameter.value ? 1 : 0;
    if (this.animationTreeRuntime) {
      delete this.animationTreeRuntime.params[oldName];
      this.animationTreeRuntime.params[parameter.name] = parameter.type === "trigger" ? false : parameter.value;
    }
    this.queueSave();
  }

  removeAnimationTreeParameter(id: string): void {
    const tree = this.activeScene.animationTree;
    if (!tree) return;
    this.beginEdit();
    const parameter = tree.parameters.find((item) => item.id === id);
    tree.parameters = tree.parameters.filter((item) => item.id !== id);
    for (const transition of tree.transitions) if (transition.parameterId === id) transition.parameterId = null;
    if (parameter && this.animationTreeRuntime) delete this.animationTreeRuntime.params[parameter.name];
    this.queueSave();
  }

  setAnimationTreeStart(id: string): void {
    this.updateAnimationTree({ startStateId: id });
  }

  setAnimationTreeParameterValue(id: string, value: number | boolean): void {
    const tree = this.activeScene.animationTree;
    const parameter = tree?.parameters.find((item) => item.id === id);
    if (!tree || !parameter) return;
    parameter.value = value;
    if (this.animationTreeRuntime) this.animationTreeRuntime.params[parameter.name] = value;
    this.queueSave();
  }

  triggerAnimationTreeParameter(id: string): void {
    const tree = this.activeScene.animationTree;
    const parameter = tree?.parameters.find((item) => item.id === id);
    if (!tree || !parameter) return;
    parameter.value = true;
    if (this.animationTreeRuntime) this.animationTreeRuntime.params[parameter.name] = true;
    this.queueSave();
  }

  getAnimationTreeRuntime(): { stateId: string; transitionTo: string | null } | null {
    const runtime = this.animationTreeRuntime;
    if (!runtime) return null;
    return { stateId: runtime.stateId, transitionTo: runtime.transition?.toId ?? null };
  }

  setPreviewTree(enabled: boolean): void {
    this.previewPlaying = false;
    if (enabled) {
      this.previewTree = true;
      this.startAnimationTree(true);
      return;
    }
    this.previewTree = false;
    this.animationTreeRuntime = null;
    const clip = this.activeScene.clips.find((item) => item.id === this.previewClipId);
    if (clip) this.applyClip(clip, 0);
  }

  getPreviewState(): { clipId: string | null; time: number; playing: boolean } {
    return { clipId: this.previewClipId, time: this.previewTime, playing: this.previewPlaying };
  }

  setPreviewClip(clipId: string): void {
    if (!this.activeScene.clips.some((clip) => clip.id === clipId)) return;
    this.previewClipId = clipId;
    this.previewTime = 0;
    this.previewPlaying = false;
    this.previewTree = false;
    this.animationTreeRuntime = null;
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    if (clip) this.applyClip(clip, 0);
  }

  setPreviewTime(time: number): void {
    const clip = this.activeScene.clips.find((item) => item.id === this.previewClipId);
    if (!clip) return;
    this.previewTime = clamp(time, 0, clip.duration);
    this.previewPlaying = false;
    this.previewTree = false;
    this.animationTreeRuntime = null;
    this.applyClip(clip, this.previewTime);
  }

  setPreviewPlaying(playing: boolean): void {
    if (!this.previewClipId) return;
    this.previewPlaying = playing;
    if (playing) {
      this.previewTree = false;
      this.animationTreeRuntime = null;
    }
  }

  createClip(name = "Animação", folderId: string | null = null): string {
    this.pushHistory();
    const clip: AnimationClip = {
      id: uid(),
      name: this.uniqueName(name),
      duration: 2,
      loop: true,
      autoplay: true,
      fps: 24,
      folderId,
      tracks: [],
    };
    this.activeScene.clips.push(clip);
    this.previewClipId = clip.id;
    this.previewTime = 0;
    this.callbacks.onClips?.(this.getClips());
    this.log(`Animação criada: ${clip.name}`, "info");
    this.queueSave();
    return clip.id;
  }

  updateClip(id: string, patch: Partial<AnimationClip>): void {
    this.beginEdit();
    const clip = this.activeScene.clips.find((item) => item.id === id);
    if (!clip) return;
    Object.assign(clip, patch);
    if (patch.duration !== undefined) clip.duration = Math.max(0.1, clip.duration);
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  deleteClip(id: string): void {
    this.pushHistory();
    const clip = this.activeScene.clips.find((item) => item.id === id);
    if (!clip) return;
    this.activeScene.clips = this.activeScene.clips.filter((item) => item.id !== id);
    if (this.previewClipId === id) {
      this.previewClipId = this.activeScene.clips[0]?.id ?? null;
      this.previewTime = 0;
    }
    this.callbacks.onClips?.(this.getClips());
    this.log(`Animação excluída: ${clip.name}`, "info");
    this.queueSave();
  }

  addKeyframe(clipId: string, nodeId: string, property: TrackProperty, boneName: string | null = null): void {
    this.beginEdit();
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    const record = this.records.get(nodeId);
    if (!clip || !record) return;
    const target = boneName ? record.object.getObjectByName(boneName) : record.object;
    if (!target) return;
    let value: number[] | string | boolean | number;
    if (property === "position") {
      value = [target.position.x, target.position.y, target.position.z];
    } else if (property === "rotation") {
      value = [target.rotation.x / DEG, target.rotation.y / DEG, target.rotation.z / DEG];
    } else if (property === "scale") {
      value = [target.scale.x, target.scale.y, target.scale.z];
    } else if (property === "opacity") {
      value = record.material ? (record.material as THREE.Material & { opacity: number }).opacity : 1;
    } else if (property === "color") {
      const material = record.material as (THREE.Material & { color?: THREE.Color }) | null;
      value = material?.color ? `#${material.color.getHexString()}` : "#ffffff";
    } else {
      value = target.visible;
    }
    let track = clip.tracks.find((item) => item.nodeId === nodeId && item.property === property && (item.boneName ?? null) === boneName);
    if (!track) {
      track = { id: uid(), nodeId, property, boneName, keys: [] };
      clip.tracks.push(track);
    }
    const time = Number(this.previewTime.toFixed(3));
    const existing = track.keys.find((key) => Math.abs(key.time - time) < 0.005);
    if (existing) existing.value = value;
    else track.keys.push({ id: uid(), time, value, easing: "linear" });
    track.keys.sort((a, b) => a.time - b.time);
    if (time > clip.duration) clip.duration = time;
    this.callbacks.onClips?.(this.getClips());
    this.log(`Keyframe ${property} @ ${time.toFixed(2)}s`, "info");
    this.queueSave();
  }

  updateKeyframe(clipId: string, trackId: string, keyId: string, patch: Partial<{ time: number; value: AnimKeyframe["value"]; easing: AnimKeyframe["easing"] }>): void {
    this.beginEdit();
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    const track = clip?.tracks.find((item) => item.id === trackId);
    const key = track?.keys.find((item) => item.id === keyId);
    if (!clip || !track || !key) return;
    Object.assign(key, patch);
    key.time = Math.max(0, Math.min(clip.duration, key.time));
    track.keys.sort((a, b) => a.time - b.time);
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  addTrack(clipId: string, nodeId: string, property: TrackProperty, boneName: string | null = null): string | null {
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    if (!clip) return null;
    const existing = clip.tracks.find((item) => item.nodeId === nodeId && item.property === property && (item.boneName ?? null) === boneName);
    if (existing) return existing.id;
    this.beginEdit();
    const track: AnimTrack = { id: uid(), nodeId, property, boneName, keys: [] };
    clip.tracks.push(track);
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
    return track.id;
  }

  removeTrack(clipId: string, trackId: string): void {
    this.beginEdit();
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    if (!clip) return;
    clip.tracks = clip.tracks.filter((item) => item.id !== trackId);
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  getModelBones(nodeId: string): Array<{ name: string; parentName: string | null; depth: number }> {
    const record = this.records.get(nodeId);
    if (!record) return [];
    const bones: Array<{ name: string; parentName: string | null; depth: number }> = [];
    record.object.traverse((child) => {
      if (!(child as THREE.Bone).isBone) return;
      let depth = 0;
      let cursor: THREE.Object3D | null = child.parent;
      while (cursor && cursor !== record.object) { depth += 1; cursor = cursor.parent; }
      bones.push({ name: child.name || `Bone ${bones.length + 1}`, parentName: child.parent && (child.parent as THREE.Bone).isBone ? child.parent.name : null, depth });
    });
    return bones;
  }


  private findBone(nodeId: string, boneName: string): THREE.Bone | null {
    const record = this.records.get(nodeId);
    if (!record) return null;
    let found: THREE.Bone | null = null;
    record.object.traverse((child) => {
      if (!found && child instanceof THREE.Bone && child.name === boneName) found = child;
    });
    return found;
  }

  getBoneTransform(nodeId: string, boneName: string): BoneTransform | null {
    const bone = this.findBone(nodeId, boneName);
    if (!bone) return null;
    return {
      position: [bone.position.x, bone.position.y, bone.position.z],
      rotation: [bone.rotation.x / DEG, bone.rotation.y / DEG, bone.rotation.z / DEG],
      scale: [bone.scale.x, bone.scale.y, bone.scale.z],
    };
  }

  setBoneTransform(nodeId: string, boneName: string, patch: Partial<BoneTransform>): void {
    const bone = this.findBone(nodeId, boneName);
    if (!bone) return;
    this.beginEdit();
    if (patch.position) bone.position.set(...patch.position);
    if (patch.rotation) bone.rotation.set(patch.rotation[0] * DEG, patch.rotation[1] * DEG, patch.rotation[2] * DEG);
    if (patch.scale) bone.scale.set(...patch.scale);
    bone.updateMatrixWorld(true);
    const data = this.activeScene.nodes.find((node) => node.id === nodeId);
    if (data) {
      data.bonePose = {
        ...(data.bonePose ?? {}),
        [boneName]: {
          position: [bone.position.x, bone.position.y, bone.position.z],
          rotation: [bone.rotation.x / DEG, bone.rotation.y / DEG, bone.rotation.z / DEG],
          scale: [bone.scale.x, bone.scale.y, bone.scale.z],
        },
      };
    }
    this.queueSave();
  }

  resetBoneTransform(nodeId: string, boneName: string): void {
    const bone = this.findBone(nodeId, boneName);
    if (!bone) return;
    this.beginEdit();
    bone.position.set(0, 0, 0);
    bone.rotation.set(0, 0, 0);
    bone.scale.set(1, 1, 1);
    bone.updateMatrixWorld(true);
    const data = this.activeScene.nodes.find((node) => node.id === nodeId);
    if (data?.bonePose) {
      delete data.bonePose[boneName];
      if (Object.keys(data.bonePose).length === 0) delete data.bonePose;
    }
    this.queueSave();
  }

  resetModelPose(nodeId: string): void {
    const record = this.records.get(nodeId);
    if (!record) return;
    this.beginEdit();
    record.object.traverse((child) => {
      if (child instanceof THREE.Bone) {
        child.position.set(0, 0, 0);
        child.rotation.set(0, 0, 0);
        child.scale.set(1, 1, 1);
      }
    });
    record.object.updateMatrixWorld(true);
    delete record.data.bonePose;
    this.queueSave();
  }

  addBone(nodeId: string, parentName: string | null = null): string | null {
    const record = this.records.get(nodeId);
    if (!record) return null;
    const existing = new Set(this.getModelBones(nodeId).map((bone) => bone.name));
    let index = existing.size + 1;
    let name = `Bone ${index}`;
    while (existing.has(name)) { index += 1; name = `Bone ${index}`; }
    this.beginEdit();
    const bone = new THREE.Bone();
    bone.name = name;
    const parent = parentName ? this.findBone(nodeId, parentName) : null;
    if (parent) {
      bone.position.set(0, 0.25, 0);
      parent.add(bone);
    } else {
      bone.position.set(0, 1, 0);
      record.object.add(bone);
    }
    record.object.updateMatrixWorld(true);
    record.object.traverse((child) => {
      if (!(child instanceof THREE.SkinnedMesh)) return;
      child.skeleton.bones.push(bone);
      child.skeleton.boneInverses.push(new THREE.Matrix4().copy(bone.matrixWorld).invert());
    });
    this.log(`Osso ${name} criado`, "info");
    this.queueSave();
    return name;
  }

  renameBone(nodeId: string, oldName: string, nextName: string): boolean {
    const clean = nextName.trim();
    if (!clean || clean === oldName) return false;
    const bone = this.findBone(nodeId, oldName);
    if (!bone) return false;
    if (this.getModelBones(nodeId).some((item) => item.name === clean)) return false;
    this.beginEdit();
    bone.name = clean;
    for (const clip of this.activeScene.clips) {
      clip.tracks.forEach((track) => {
        if (track.nodeId === nodeId && track.boneName === oldName) track.boneName = clean;
      });
    }
    (this.activeScene.poses ?? []).forEach((pose) => {
      if (pose.nodeId === nodeId && pose.bones[oldName]) {
        pose.bones[clean] = pose.bones[oldName];
        delete pose.bones[oldName];
      }
    });
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
    return true;
  }

  deleteBone(nodeId: string, boneName: string): boolean {
    const bone = this.findBone(nodeId, boneName);
    if (!bone) return false;
    this.beginEdit();
    const parent = bone.parent;
    for (const child of [...bone.children]) if (child instanceof THREE.Bone) parent?.add(child);
    bone.parent?.remove(bone);
    const record = this.records.get(nodeId);
    record?.object.traverse((child) => {
      if (!(child instanceof THREE.SkinnedMesh)) return;
      const index = child.skeleton.bones.indexOf(bone);
      if (index >= 0) {
        child.skeleton.bones.splice(index, 1);
        child.skeleton.boneInverses.splice(index, 1);
      }
    });
    for (const clip of this.activeScene.clips) {
      clip.tracks = clip.tracks.filter((track) => !(track.nodeId === nodeId && track.boneName === boneName));
    }
    (this.activeScene.poses ?? []).forEach((pose) => { delete pose.bones[boneName]; });
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
    return true;
  }

  getPoses(): PosePreset[] {
    return clone(this.activeScene.poses ?? []);
  }

  savePose(nodeId: string, name: string): string | null {
    const record = this.records.get(nodeId);
    if (!record) return null;
    const bones: Record<string, BoneTransform> = {};
    record.object.traverse((child) => {
      if (!(child instanceof THREE.Bone) || !child.name) return;
      bones[child.name] = {
        position: [child.position.x, child.position.y, child.position.z],
        rotation: [child.rotation.x / DEG, child.rotation.y / DEG, child.rotation.z / DEG],
        scale: [child.scale.x, child.scale.y, child.scale.z],
      };
    });
    if (Object.keys(bones).length === 0) return null;
    this.beginEdit();
    const pose: PosePreset = { id: uid(), name: name.trim() || "Pose", nodeId, bones };
    this.activeScene.poses = [...(this.activeScene.poses ?? []), pose];
    this.queueSave();
    this.log(`Pose salva: ${pose.name}`, "info");
    return pose.id;
  }

  applyPose(nodeId: string, poseId: string): boolean {
    const pose = (this.activeScene.poses ?? []).find((item) => item.id === poseId && item.nodeId === nodeId);
    if (!pose) return false;
    this.beginEdit();
    for (const [boneName, transform] of Object.entries(pose.bones)) {
      const bone = this.findBone(nodeId, boneName);
      if (!bone) continue;
      bone.position.set(...transform.position);
      bone.rotation.set(transform.rotation[0] * DEG, transform.rotation[1] * DEG, transform.rotation[2] * DEG);
      bone.scale.set(...transform.scale);
    }
    this.records.get(nodeId)?.object.updateMatrixWorld(true);
    const data = this.activeScene.nodes.find((node) => node.id === nodeId);
    if (data) data.bonePose = clone(pose.bones);
    this.queueSave();
    return true;
  }

  deletePose(poseId: string): void {
    this.beginEdit();
    this.activeScene.poses = (this.activeScene.poses ?? []).filter((pose) => pose.id !== poseId);
    this.queueSave();
  }

  setWeightPaint(config: { nodeId: string; boneName: string; mode: "add" | "subtract" | "normalize"; radius: number; strength: number } | null): void {
    this.weightPaint = config;
    this.canvas.style.cursor = config ? "crosshair" : "default";
    if (config) this.log(`Pintura de pesos: ${config.boneName}`, "info");
  }

  getWeightPaint(): { nodeId: string; boneName: string; mode: "add" | "subtract" | "normalize"; radius: number; strength: number } | null {
    return this.weightPaint;
  }

  getSkinInfo(nodeId: string): { meshes: number; vertices: number; bones: number } {
    const record = this.records.get(nodeId);
    let meshes = 0;
    let vertices = 0;
    let bones = 0;
    record?.object.traverse((child) => {
      if (!(child instanceof THREE.SkinnedMesh)) return;
      meshes += 1;
      vertices += child.geometry.getAttribute("position")?.count ?? 0;
      bones = Math.max(bones, child.skeleton.bones.length);
    });
    return { meshes, vertices, bones };
  }

  normalizeSkinWeights(nodeId: string): number {
    const record = this.records.get(nodeId);
    if (!record) return 0;
    let meshes = 0;
    record.object.traverse((child) => {
      if (!(child instanceof THREE.SkinnedMesh)) return;
      const weight = child.geometry.getAttribute("skinWeight");
      if (!(weight instanceof THREE.BufferAttribute)) return;
      for (let index = 0; index < weight.count; index += 1) {
        const values = [weight.getX(index), weight.getY(index), weight.getZ(index), weight.getW(index)];
        const total = values.reduce((sum, value) => sum + value, 0);
        const scale = total > 0.00001 ? 1 / total : 0;
        weight.setXYZW(index, values[0] * scale, values[1] * scale, values[2] * scale, values[3] * scale);
      }
      weight.needsUpdate = true;
      meshes += 1;
    });
    if (meshes) this.queueSave();
    return meshes;
  }

  private paintWeightsAt(clientX: number, clientY: number): void {
    const config = this.weightPaint;
    if (!config || this.getWorkspace() !== "3d") return;
    const record = this.records.get(config.nodeId);
    if (!record) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.editorCamera);
    const hits = this.raycaster.intersectObject(record.object, true);
    const bounds = new THREE.Box3().setFromObject(record.object);
    const modelSize = bounds.isEmpty() ? 1 : Math.max(bounds.getSize(new THREE.Vector3()).x, bounds.getSize(new THREE.Vector3()).y, bounds.getSize(new THREE.Vector3()).z);
    const radius = Math.max(0.001, config.radius * modelSize);
    let painted = 0;
    const local = new THREE.Vector3();
    const world = new THREE.Vector3();
    for (const hit of hits) {
      const mesh = hit.object;
      if (!(mesh instanceof THREE.SkinnedMesh)) continue;
      const boneIndex = mesh.skeleton.bones.findIndex((bone) => bone.name === config.boneName);
      if (boneIndex < 0) continue;
      const position = mesh.geometry.getAttribute("position");
      const skinIndex = mesh.geometry.getAttribute("skinIndex");
      const skinWeight = mesh.geometry.getAttribute("skinWeight");
      if (!(position instanceof THREE.BufferAttribute) || !(skinIndex instanceof THREE.BufferAttribute) || !(skinWeight instanceof THREE.BufferAttribute)) continue;
      for (let index = 0; index < position.count; index += 1) {
        local.fromBufferAttribute(position, index);
        world.copy(local);
        mesh.localToWorld(world);
        const distance = world.distanceTo(hit.point);
        if (distance > radius) continue;
        const values = [skinWeight.getX(index), skinWeight.getY(index), skinWeight.getZ(index), skinWeight.getW(index)];
        const indices = [skinIndex.getX(index), skinIndex.getY(index), skinIndex.getZ(index), skinIndex.getW(index)];
        let slot = indices.indexOf(boneIndex);
        if (slot < 0) slot = values.indexOf(Math.min(...values));
        const falloff = Math.max(0, 1 - distance / Math.max(0.0001, radius));
        const delta = config.mode === "normalize" ? 0 : config.strength * falloff * (config.mode === "subtract" ? -1 : 1);
        values[slot] = Math.max(0, Math.min(1, values[slot] + delta));
        if (values[slot] > 0) indices[slot] = boneIndex;
        const total = values.reduce((sum, value) => sum + value, 0);
        const scale = total > 0.00001 ? 1 / total : 0;
        skinIndex.setXYZW(index, indices[0], indices[1], indices[2], indices[3]);
        skinWeight.setXYZW(index, values[0] * scale, values[1] * scale, values[2] * scale, values[3] * scale);
        painted += 1;
      }
      skinIndex.needsUpdate = true;
      skinWeight.needsUpdate = true;
    }
    if (painted > 0) this.log(`${painted} vértice(s) pintado(s) em ${config.boneName}`, "info");
  }

  createHumanoidRig(nodeId: string): boolean {
    const record = this.records.get(nodeId);
    if (!record) return false;
    if (this.getModelBones(nodeId).length > 0) {
      this.log("Este modelo já possui esqueleto", "warn");
      return false;
    }
    const meshes: THREE.Mesh[] = [];
    record.object.traverse((child) => {
      if (child instanceof THREE.Mesh && !(child instanceof THREE.SkinnedMesh) && !child.userData.outline) meshes.push(child);
    });
    if (meshes.length === 0) {
      this.log("Nenhuma malha para rigar", "warn");
      return false;
    }
    const box = new THREE.Box3().setFromObject(record.object);
    if (box.isEmpty()) return false;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const localPoint = (x: number, y: number, z: number) => record.object.worldToLocal(new THREE.Vector3(
      center.x + size.x * x,
      center.y + size.y * y,
      center.z + size.z * z,
    ));
    const bones: THREE.Bone[] = [];
    const make = (name: string, point: THREE.Vector3, parent: THREE.Bone | null) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.copy(point);
      if (parent) parent.add(bone); else record.object.add(bone);
      bones.push(bone);
      return bone;
    };
    const hips = make("Hips", localPoint(0, 0.5, 0), null);
    const spine = make("Spine", localPoint(0, 0.6, 0), hips);
    const chest = make("Chest", localPoint(0, 0.7, 0), spine);
    const neck = make("Neck", localPoint(0, 0.8, 0), chest);
    const head = make("Head", localPoint(0, 0.9, 0), neck);
    make("Jaw", localPoint(0, 0.86, 0.04), head);
    make("Eye.L", localPoint(-0.035, 0.91, 0.055), head);
    make("Eye.R", localPoint(0.035, 0.91, 0.055), head);
    for (const side of [-1, 1] as const) {
      const suffix = side < 0 ? "L" : "R";
      const shoulder = make(`Shoulder.${suffix}`, localPoint(side * 0.16, 0.77, 0), chest);
      const upperArm = make(`UpperArm.${suffix}`, localPoint(side * 0.28, 0.73, 0), shoulder);
      const lowerArm = make(`LowerArm.${suffix}`, localPoint(side * 0.39, 0.63, 0), upperArm);
      const hand = make(`Hand.${suffix}`, localPoint(side * 0.47, 0.54, 0), lowerArm);
      ["Thumb", "Index", "Middle", "Ring", "Pinky"].forEach((finger, index) => {
        make(`${finger}.${suffix}`, localPoint(side * (0.49 + index * 0.012), 0.53, -0.02 + index * 0.01), hand);
      });
      const thigh = make(`Thigh.${suffix}`, localPoint(side * 0.11, 0.42, 0), hips);
      const shin = make(`Shin.${suffix}`, localPoint(side * 0.11, 0.23, 0), thigh);
      make(`Foot.${suffix}`, localPoint(side * 0.11, 0.05, 0.08), shin);
    }
    record.object.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    const bindMatrix = new THREE.Matrix4().copy(record.object.matrixWorld).invert();
    for (const mesh of meshes) {
      mesh.updateMatrixWorld(true);
      const geometry = mesh.geometry.clone();
      const position = geometry.getAttribute("position");
      const skinIndex = new THREE.Uint16BufferAttribute(new Uint16Array(position.count * 4), 4);
      const skinWeight = new THREE.Float32BufferAttribute(new Float32Array(position.count * 4), 4);
      const point = new THREE.Vector3();
      for (let index = 0; index < position.count; index += 1) {
        point.fromBufferAttribute(position, index);
        mesh.localToWorld(point);
        let nearest = 0;
        let nearestDistance = Infinity;
        bones.forEach((bone, boneIndex) => {
          const distance = point.distanceTo(bone.getWorldPosition(new THREE.Vector3()));
          if (distance < nearestDistance) { nearestDistance = distance; nearest = boneIndex; }
        });
        skinIndex.setXYZW(index, nearest, 0, 0, 0);
        skinWeight.setXYZW(index, 1, 0, 0, 0);
      }
      geometry.setAttribute("skinIndex", skinIndex);
      geometry.setAttribute("skinWeight", skinWeight);
      const skinned = new THREE.SkinnedMesh(geometry, mesh.material);
      skinned.name = mesh.name;
      skinned.position.copy(mesh.position);
      skinned.quaternion.copy(mesh.quaternion);
      skinned.scale.copy(mesh.scale);
      skinned.castShadow = mesh.castShadow;
      skinned.receiveShadow = mesh.receiveShadow;
      skinned.frustumCulled = false;
      const meshBind = new THREE.Matrix4().copy(bindMatrix).multiply(mesh.matrixWorld);
      skinned.bind(skeleton, meshBind);
      mesh.parent?.add(skinned);
      mesh.parent?.remove(mesh);
    }
    record.data.mesh && (record.data.mesh.autoRig = true);
    this.log(`Rig humanoide criado com ${bones.length} ossos`, "info");
    this.callbacks.onSelection?.(this.getSelection());
    this.queueSave();
    return true;
  }

  removeKeyframe(clipId: string, trackId: string, keyId: string): void {
    this.beginEdit();
    const clip = this.activeScene.clips.find((item) => item.id === clipId);
    if (!clip) return;
    const track = clip.tracks.find((item) => item.id === trackId);
    if (!track) return;
    track.keys = track.keys.filter((key) => key.id !== keyId);
    if (track.keys.length === 0) clip.tracks = clip.tracks.filter((item) => item.id !== trackId);
    this.callbacks.onClips?.(this.getClips());
    this.queueSave();
  }

  stopPreview(): void {
    this.previewPlaying = false;
    this.previewTime = 0;
    this.buildScene();
    this.callbacks.onSelection?.(this.getSelection());
  }

  // ----------------------------------------------------------------- history

  pushHistory(): void {
    const entry = {
      nodes: clone(this.activeScene.nodes),
      clips: clone(this.activeScene.clips),
      assets: clone(this.project.assets),
    };
    this.history.push(entry);
    if (this.history.length > 60) this.history.shift();
    this.redoStack = [];
  }

  beginEdit(): void {
    const now = performance.now();
    if (now - this.lastEditAt > 700) this.pushHistory();
    this.lastEditAt = now;
  }

  getHistoryState(): { canUndo: boolean; canRedo: boolean } {
    return { canUndo: this.history.length > 0, canRedo: this.redoStack.length > 0 };
  }

  undo(): void {
    const entry = this.history.pop();
    if (!entry) return;
    this.redoStack.push({
      nodes: clone(this.activeScene.nodes),
      clips: clone(this.activeScene.clips),
      assets: clone(this.project.assets),
    });
    this.activeScene.nodes = entry.nodes;
    this.activeScene.clips = entry.clips;
    this.project.assets = entry.assets;
    this.clearTextureCache();
    this.selectedNodeId = null;
    this.selectedAsset = null;
    this.buildScene();
    this.callbacks.onAssets?.(this.getAssets());
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onClips?.(this.getClips());
    this.callbacks.onSelection?.(null);
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.log("Desfeito", "info");
    this.queueSave();
  }

  redo(): void {
    const entry = this.redoStack.pop();
    if (!entry) return;
    this.history.push({
      nodes: clone(this.activeScene.nodes),
      clips: clone(this.activeScene.clips),
      assets: clone(this.project.assets),
    });
    this.activeScene.nodes = entry.nodes;
    this.activeScene.clips = entry.clips;
    this.project.assets = entry.assets;
    this.clearTextureCache();
    this.selectedNodeId = null;
    this.selectedAsset = null;
    this.buildScene();
    this.callbacks.onAssets?.(this.getAssets());
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onClips?.(this.getClips());
    this.callbacks.onSelection?.(null);
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    this.log("Refeito", "info");
    this.queueSave();
  }

  // -------------------------------------------------------------------- save

  async save(showLog = true, notifyChange = true): Promise<void> {
    this.project.activeSceneId = this.activeSceneId;
    this.callbacks.onSaveState?.({ status: "saving" });
    try {
      const snapshot = clone(this.project);
      await saveProjectData(snapshot, this.storageKey);
      if (showLog || Date.now() - this.lastSnapshotAt > 60_000) {
        await saveSnapshot(snapshot, this.storageKey);
        this.lastSnapshotAt = Date.now();
      }
      this.callbacks.onSaveState?.({ status: "saved", at: Date.now() });
      if (notifyChange) this.callbacks.onProjectChange?.(snapshot);
      if (showLog) this.log("Projeto salvo", "info");
    } catch (error) {
      const message = (error as Error).message;
      this.callbacks.onSaveState?.({ status: "error", error: message });
      this.log(`Falha ao salvar: ${message}`, "error");
    }
  }

  async listSnapshots(): Promise<SnapshotMeta[]> {
    return listProjectSnapshots(this.storageKey);
  }

  async restoreSnapshot(snapshotId: string): Promise<boolean> {
    const data = await loadSnapshot(this.storageKey, snapshotId);
    if (!data) return false;
    this.applyProjectData(data, { save: true, log: "Alterações recuperadas do histórico" });
    return true;
  }

  applyProjectData(
    data: ProjectData,
    options: { save?: boolean; log?: string; notifyChange?: boolean; preserveSelection?: boolean } = {},
  ): void {
    const previousSelection = options.preserveSelection ? this.selectedNodeId : null;
    for (const id of Array.from(this.pluginRuntimes.keys())) this.deactivatePlugin(id, false);
    this.pluginRuntimes.clear();
    this.project = data;
    this.normalizeProject();
    this.activeSceneId = data.activeSceneId;
    this.selectedNodeId = null;
    this.selectedAsset = null;
    this.history = [];
    this.redoStack = [];
    this.textureCache.forEach((entry) => entry.texture.dispose());
    this.textureCache.clear();
    this.setActiveScene(data.activeSceneId, true);
    this.activateEnabledPlugins();
    this.callbacks.onTree?.(this.getTree());
    this.callbacks.onAssets?.(this.getAssets());
    this.callbacks.onClips?.(this.getClips());
    this.callbacks.onSceneSettings?.(this.getSceneSettings());
    this.callbacks.onRenderSettings?.(this.getRenderSettings());
    this.callbacks.onSelection?.(null);
    if (previousSelection && this.activeScene.nodes.some((node) => node.id === previousSelection)) {
      this.selectNode(previousSelection);
    }
    this.callbacks.onPhysics?.(this.getPhysicsInfo());
    if (options.log) this.log(options.log, "info");
    if (options.save) void this.save(false, options.notifyChange !== false);
  }

  private queueSave(): void {
    if (this.saveTimer) window.clearTimeout(this.saveTimer);
    this.callbacks.onSaveState?.({ status: "idle" });
    this.saveTimer = window.setTimeout(() => {
      void this.save(false);
    }, 700);
  }

  getProjectData(): ProjectData {
    return clone(this.project);
  }

  exportProject(): void {
    downloadProject(this.project);
    this.log("Projeto exportado", "info");
  }

  async importProject(file: File): Promise<void> {
    try {
      const data = await readProjectFile(file);
      this.applyProjectData(data, { save: true, log: "Projeto importado" });
    } catch (error) {
      this.log(`Falha ao importar projeto: ${(error as Error).message}`, "error");
    }
  }

  // ------------------------------------------------------------------ console

  getLogs(): LogEntry[] {
    return [...this.logs];
  }

  clearLogs(): void {
    this.logs = [];
    this.callbacks.onLogsCleared?.();
  }

  runCommand(input: string): void {
    const [command, ...args] = input.trim().split(/\s+/);
    if (!command) return;
    this.log(`> ${input}`, "info");
    if (command === "help") {
      this.log("Comandos: stats, play, pause, stop, gravity x y z, select <nome>, spawn cube|sphere|light|camera, wireframe on|off, save, clear", "info");
    } else if (command === "stats") {
      const stats = this.getStats();
      this.log(`FPS ${stats.fps} · ${stats.calls} draws · ${stats.triangles} triângulos · ${stats.bodies} corpos · ${stats.nodes} nós`, "info");
    } else if (command === "play") this.play();
    else if (command === "pause") this.togglePause();
    else if (command === "stop") this.stop();
    else if (command === "select") {
      const name = args.join(" ");
      const node = this.activeScene.nodes.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (node) this.selectNode(node.id);
      else this.log(`Nó não encontrado: ${name}`, "warn");
    } else if (command === "spawn") {
      const kind = args[0];
      if (kind === "cube") this.addPrimitive("box");
      else if (kind === "sphere") this.addPrimitive("sphere");
      else if (kind === "light") this.addLight();
      else if (kind === "camera") this.addCamera();
      else this.log("spawn cube|sphere|light|camera", "warn");
    } else if (command === "gravity") {
      const gravity: [number, number, number] = [
        Number(args[0] ?? 0),
        Number(args[1] ?? -9.81),
        Number(args[2] ?? 0),
      ];
      this.setSceneSettings({ gravity });
      this.log(`Gravidade: ${gravity.join(", ")}`, "info");
    } else if (command === "wireframe") {
      const enabled = args[0] !== "off";
      this.records.forEach((record) => {
        if (record.material && "wireframe" in record.material) {
          (record.material as THREE.MeshStandardMaterial).wireframe = enabled;
        }
      });
      this.log(`Wireframe ${enabled ? "ativado" : "desativado"}`, "info");
    } else if (command === "save") {
      void this.save();
    } else if (command === "clear") {
      this.clearLogs();
    } else {
      this.log(`Comando desconhecido: ${command}`, "warn");
    }
  }

  log(message: string, level: LogEntry["level"] = "info"): void {
    const entry: LogEntry = {
      id: this.logId++,
      time: new Date().toLocaleTimeString("pt-BR", { hour12: false }),
      level,
      message,
    };
    this.logs.push(entry);
    if (this.logs.length > 300) this.logs.shift();
    this.callbacks.onLog?.(entry);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("resize", this.onWindowResize);
    this.resizeObserver.disconnect();
    if (this.saveTimer) window.clearTimeout(this.saveTimer);
    if (this.physicsRebuildTimer) window.clearTimeout(this.physicsRebuildTimer);
    this.modelCache.clear();
    void this.save(false);
    this.stopAudio();
    for (const id of Array.from(this.pluginRuntimes.keys())) this.deactivatePlugin(id, false);
    this.pluginRuntimes.clear();
    this.transitionOverlay?.remove();
    this.transitionOverlay = null;
    this.physics?.dispose();
    this.controls3D.dispose();
    this.controls2D.dispose();
    this.transform.dispose();
    this.textureCache.forEach((entry) => entry.texture.dispose());
    this.textureCache.clear();
    this.geometryCache.forEach((geometry) => geometry.dispose());
    this.geometryCache.clear();
    this.toonGradients.forEach((texture) => texture.dispose());
    this.toonGradients.clear();
    this.atmosphere.dispose();
    this.environmentTexture?.dispose();
    this.grid3D.dispose();
    this.clearSkybox();
    if (this.rootGroup) this.disposeObjectTree(this.rootGroup);
    this.renderer.dispose();
  }
}

const DEFAULT_SCRIPT = `// Controlador principal do objeto.
// O editor aceita quantas linhas forem necessárias: escreva sistemas completos aqui.

const CONFIG = {
  velocidade: 4.5,
  velocidadeCorrida: 7.5,
  forcaPulo: 7,
  gravidade: -20,
  alturaChao: 0,
  suavidadeGiro: 10,
  vidaMaxima: 100,
};

const estado = {
  vida: CONFIG.vidaMaxima,
  velocidadeY: 0,
  noChao: true,
  correndo: false,
  tempo: 0,
  pontuacao: 0,
};

function limitar(valor, minimo, maximo) {
  return Math.max(minimo, Math.min(maximo, valor));
}

function aproximar(atual, alvo, velocidade, delta) {
  return atual + (alvo - atual) * Math.min(1, velocidade * delta);
}

function lerEntrada(api) {
  const horizontal = api.input.axis("KeyA", "KeyD") + api.input.axis("ArrowLeft", "ArrowRight");
  const vertical = api.input.axis("KeyS", "KeyW") + api.input.axis("ArrowDown", "ArrowUp");
  return {
    horizontal: limitar(horizontal, -1, 1),
    vertical: limitar(vertical, -1, 1),
    pulo: api.input.justPressed("Space"),
    correr: api.input.isDown("ShiftLeft") || api.input.isDown("ShiftRight"),
  };
}

function mover(api, entrada, delta) {
  const velocidade = entrada.correr ? CONFIG.velocidadeCorrida : CONFIG.velocidade;
  const alvoX = entrada.horizontal * velocidade;
  const alvoZ = entrada.vertical * velocidade;
  const posicao = api.node.position;

  api.node.setPosition(
    posicao[0] + alvoX * delta,
    posicao[1],
    posicao[2] + alvoZ * delta,
  );

  if (Math.abs(alvoX) + Math.abs(alvoZ) > 0.01) {
    const angulo = Math.atan2(alvoX, alvoZ) * 180 / Math.PI;
    const rotacao = api.node.rotation;
    api.node.setRotation(rotacao[0], aproximar(rotacao[1], angulo, CONFIG.suavidadeGiro, delta), rotacao[2]);
  }
}

function aplicarFisica(api, entrada, delta) {
  const posicao = api.node.position;

  if (entrada.pulo && estado.noChao) {
    estado.velocidadeY = CONFIG.forcaPulo;
    estado.noChao = false;
  }

  estado.velocidadeY += CONFIG.gravidade * delta;
  const proximaY = posicao[1] + estado.velocidadeY * delta;

  if (proximaY <= CONFIG.alturaChao) {
    estado.velocidadeY = 0;
    estado.noChao = true;
    api.node.setPosition(posicao[0], CONFIG.alturaChao, posicao[2]);
  } else {
    api.node.setPosition(posicao[0], proximaY, posicao[2]);
  }
}

return {
  start(api) {
    estado.vida = CONFIG.vidaMaxima;
    estado.tempo = 0;
    api.log("Controlador iniciado em " + api.node.name);
  },

  update(api, delta) {
    estado.tempo += delta;
    estado.correndo = api.input.isDown("ShiftLeft") || api.input.isDown("ShiftRight");

    const entrada = lerEntrada(api);
    mover(api, entrada, delta);
    aplicarFisica(api, entrada, delta);

    if (estado.vida <= 0) {
      api.log("Objeto derrotado. Reinicie a cena para tentar novamente.");
    }
  },
};`;

function primitiveName(primitive: PrimitiveKind): string {
  const names: Record<string, string> = {
    box: "Cubo",
    sphere: "Esfera",
    plane: "Plano",
    cylinder: "Cilindro",
    cone: "Cone",
    torus: "Toro",
    capsule: "Cápsula",
    octahedron: "Octaedro",
    terrain: "Terreno",
    model: "Modelo",
  };
  return names[primitive] ?? primitive;
}

