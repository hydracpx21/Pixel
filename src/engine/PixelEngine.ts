import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";

export type ToolMode = "select" | "translate" | "rotate" | "scale";
export type ShadingMode = "shaded" | "wireframe" | "solid";
export type CameraMode = "perspective" | "orthographic";
export type NodeType = "root" | "group" | "light" | "mesh" | "sky" | "fog" | "camera";

export interface TreeNode {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  expandable: boolean;
  children: TreeNode[];
}

export interface SelectionInfo {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  materialColor?: string;
  light?: { color: string; intensity: number; angle: number; shadows: boolean };
  environment?: { energy: number; skyColor: string; fogNear: number; fogFar: number; fogColor: string };
  camera?: { fov: number };
}

export interface EngineStats {
  fps: number;
  cpuMs: number;
  gpuMs: number;
  triangles: number;
  drawCalls: number;
  memoryUsed: number;
  memoryTotal: number;
}

export interface LogEntry {
  id: number;
  time: string;
  level: "info" | "warn" | "error";
  message: string;
}

export interface AnimationInfo {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface AssetItem {
  id: string;
  name: string;
  kind: "scene" | "model" | "material" | "texture";
  nodeId?: string;
}

export interface AssetFolder {
  id: string;
  name: string;
  items: AssetItem[];
}

export interface EngineCallbacks {
  onTreeChange?: () => void;
  onSelectionChange?: (selection: SelectionInfo | null) => void;
  onTransform?: (selection: SelectionInfo | null) => void;
  onStats?: (stats: EngineStats) => void;
  onLog?: (entry: LogEntry) => void;
  onZoom?: (zoom: number) => void;
  onHistory?: (canUndo: boolean, canRedo: boolean) => void;
  onPlayingChange?: (playing: boolean, paused: boolean) => void;
  onAnimations?: (animations: AnimationInfo[]) => void;
}

interface NodeRecord {
  id: string;
  name: string;
  type: NodeType;
  object: THREE.Object3D;
  parentId: string | null;
  children: string[];
  light?: THREE.DirectionalLight;
  material?: THREE.MeshToonMaterial;
  materialName?: string;
  camera?: THREE.PerspectiveCamera;
}

interface SnapshotNode {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  visible: boolean;
}

interface Snapshot {
  nodes: Record<string, SnapshotNode>;
  light: { color: string; intensity: number; angle: number; shadows: boolean };
  environment: { energy: number; skyColor: string };
  materials: Record<string, string>;
}

const CLOTH = 0x1d2233;
const CLOTH_DARK = 0x141826;
const SKIN = 0xe8c19c;
const HAIR = 0x10131d;
const STONE = 0xe8e3d7;
const STONE_DARK = 0xc7c0b1;
const ROOF = 0x2f5fa8;
const GRASS = 0x6fae57;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addOutline(mesh: THREE.Mesh, thickness = 0.04) {
  const outline = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({ color: 0x0b1420, side: THREE.BackSide }),
  );
  outline.scale.setScalar(1 + thickness);
  outline.userData.isOutline = true;
  outline.raycast = () => {};
  mesh.add(outline);
}

export class PixelEngine {
  private canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.Camera;
  private cameraMode: CameraMode = "perspective";
  private orbit: OrbitControls;
  private transform: TransformControls;
  private transformHelper: THREE.Object3D;
  private gradientMap: THREE.DataTexture;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private skyMaterial: THREE.ShaderMaterial;
  private fog: THREE.Fog;
  private grid: THREE.GridHelper;
  private selectionHelper: THREE.Object3D | null = null;
  private selectedId: string | null = null;
  private nodes = new Map<string, NodeRecord>();
  private objectToNode = new Map<string, string>();
  private clouds: THREE.Group[] = [];
  private trees: THREE.Group[] = [];
  private water: THREE.Mesh | null = null;
  private cape: THREE.Mesh | null = null;
  private capeBase: Float32Array | null = null;
  private waterfalls: THREE.Mesh[] = [];
  private playing = false;
  private paused = false;
  private elapsed = 0;
  private lastTime = 0;
  private frameId = 0;
  private disposed = false;
  private logs: LogEntry[] = [];
  private logSeq = 0;
  private tool: ToolMode = "select";
  private shading: ShadingMode = "shaded";
  private gridVisible = true;
  private animFlags: Record<string, boolean> = {
    clouds: true,
    water: true,
    trees: true,
    cape: true,
  };
  private initialCameraDistance = 1;
  private history: Snapshot[] = [];
  private historyIndex = -1;
  private frameSamples: number[] = [];
  private cpuSamples: number[] = [];
  private lastStatsAt = 0;
  private lastZoomAt = 0;
  private resizeObserver: ResizeObserver;
  private onPointerDown: (event: PointerEvent) => void;
  private onPointerUp: (event: PointerEvent) => void;
  private pointerStart = { x: 0, y: 0 };
  private nodeCounter = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.fog = new THREE.Fog(0xcfe9ff, 90, 330);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1400);
    this.camera.position.set(2, 15, 46);
    this.orthoCamera = new THREE.OrthographicCamera(-40, 40, 24, -24, 0.1, 1400);
    this.orthoCamera.position.copy(this.camera.position);
    this.activeCamera = this.camera;

    this.gradientMap = this.createGradientMap();

    const root = new THREE.Group();
    root.name = "Cena Principal";
    this.scene.add(root);
    this.addRecord("root", "Cena Principal", "root", root, null);

    this.hemi = new THREE.HemisphereLight(0xbfe4ff, 0x4f6f42, 0.9);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d8, 2.4);
    this.sun.position.set(42, 58, 26);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 260;
    this.sun.shadow.camera.left = -90;
    this.sun.shadow.camera.right = 90;
    this.sun.shadow.camera.top = 90;
    this.sun.shadow.camera.bottom = -90;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color("#2f8ed6") },
        bottomColor: { value: new THREE.Color("#e3f4ff") },
      },
      vertexShader:
        "varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vPos; void main() { float h = normalize(vPos).y; vec3 c = mix(bottomColor, topColor, smoothstep(-0.05, 0.62, h)); gl_FragColor = vec4(c, 1.0); }",
    });

    this.buildEnvironment(root);
    this.buildTerrain(root);
    this.buildWater(root);
    this.buildVegetation(root);
    this.buildCastle(root);
    this.buildCharacter(root);
    this.buildCameraNode(root);
    this.buildSkyDetails(root);

    this.grid = new THREE.GridHelper(140, 70, 0x2f81f7, 0x1d2c3c);
    this.grid.position.y = 0.08;
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.32;
    this.grid.visible = false;
    this.scene.add(this.grid);

    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.target.set(0, 9, -10);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 6;
    this.orbit.maxDistance = 180;
    this.orbit.maxPolarAngle = 1.52;
    this.orbit.update();
    this.initialCameraDistance = this.camera.position.distanceTo(this.orbit.target);
    this.orbit.addEventListener("change", () => this.emitZoom());

    this.transform = new TransformControls(this.camera, canvas);
    this.transform.setSize(0.9);
    this.transformHelper = this.transform.getHelper();
    this.transformHelper.userData.isHelper = true;
    this.scene.add(this.transformHelper);
    this.transform.addEventListener("dragging-changed", (event) => {
      const dragging = (event as unknown as { value: boolean }).value;
      this.orbit.enabled = !dragging;
      if (dragging) this.pushHistory();
      else this.callbacks.onTransform?.(this.getSelection());
    });
    this.transform.addEventListener("objectChange", () => {
      this.updateSelectionHelper();
      this.callbacks.onTransform?.(this.getSelection());
    });

    this.onPointerDown = (event) => {
      this.pointerStart = { x: event.clientX, y: event.clientY };
    };
    this.onPointerUp = (event) => {
      const moved = Math.hypot(event.clientX - this.pointerStart.x, event.clientY - this.pointerStart.y);
      if (moved < 5 && !this.transform.dragging) this.pick(event);
    };
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.resize();

    this.log("Motor Pixel inicializado", "info");
    this.log("Cena Principal carregada", "info");
    this.log(`Renderizador: ${this.getRendererName()}`, "info");
    this.history = [this.capture()];
    this.historyIndex = 0;
    this.callbacks.onHistory?.(false, false);
    this.callbacks.onAnimations?.(this.getAnimations());
  }

  private addRecord(
    id: string,
    name: string,
    type: NodeType,
    object: THREE.Object3D,
    parentId: string | null,
    extras: Partial<NodeRecord> = {},
  ) {
    const record: NodeRecord = { id, name, type, object, parentId, children: [], ...extras };
    this.nodes.set(id, record);
    this.objectToNode.set(object.uuid, id);
    if (parentId) this.nodes.get(parentId)?.children.push(id);
    return record;
  }

  private createGradientMap() {
    const data = new Uint8Array([72, 150, 255]);
    const texture = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  }

  private toon(color: THREE.ColorRepresentation, extra: Partial<THREE.MeshToonMaterialParameters> = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.gradientMap, ...extra });
  }

  private heightAt(x: number, z: number) {
    let h = 1.6 + Math.sin(x * 0.045) * Math.cos(z * 0.05) * 1.9 + Math.sin(x * 0.11 + 1.7) * 0.55;
    const castle = Math.hypot(x - 22, z + 26);
    h += 13 * Math.exp(-(castle * castle) / (2 * 22 * 22));
    const lake = Math.hypot(x - 8, z - 10);
    h -= 6.4 * Math.exp(-(lake * lake) / (2 * 20 * 20));
    const char = Math.hypot(x + 24, z - 18);
    h += 3.2 * Math.exp(-(char * char) / (2 * 10 * 10));
    return h;
  }

  private buildEnvironment(root: THREE.Group) {
    const env = new THREE.Group();
    env.name = "Ambiente";
    root.add(env);
    this.addRecord("ambiente", "Ambiente", "group", env, "root");

    env.add(this.sun);
    env.add(this.sun.target);
    this.sun.target.position.set(0, 6, -10);
    this.addRecord("luz", "DirectionalLight", "light", this.sun, "ambiente", {
      light: this.sun,
    });

    const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), this.skyMaterial);
    sky.userData.noSelect = true;
    sky.renderOrder = -10;
    env.add(sky);
    this.addRecord("ceu", "Sky", "sky", sky, "ambiente");

    const fogAnchor = new THREE.Object3D();
    env.add(fogAnchor);
    this.addRecord("nevoa", "Névoa", "fog", fogAnchor, "ambiente");
  }

  private buildTerrain(root: THREE.Group) {
    const geometry = new THREE.PlaneGeometry(260, 260, 80, 80);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors: number[] = [];
    const base = new THREE.Color(GRASS);
    const low = new THREE.Color(0x4c8a45);
    const high = new THREE.Color(0x94cd70);

    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const y = this.heightAt(x, z);
      position.setY(i, y);
      const t = THREE.MathUtils.clamp((y - 0.5) / 13, 0, 1);
      const color = y < 1.6 ? low.clone().lerp(base, THREE.MathUtils.clamp(y / 1.6, 0, 1)) : base.clone().lerp(high, t);
      colors.push(color.r, color.g, color.b);
    }

    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = this.toon(0xffffff, { vertexColors: true });
    const terrain = new THREE.Mesh(geometry, material);
    terrain.receiveShadow = true;
    terrain.name = "Terreno";
    root.add(terrain);
    this.addRecord("terreno", "Terreno", "mesh", terrain, "root", {
      material,
      materialName: "toon_verde",
    });

    const cliffMaterial = this.toon(0x8b8f96);
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), cliffMaterial);
    cliff.position.set(-28, this.heightAt(-28, 15) - 0.6, 15);
    cliff.scale.set(1.8, 1.2, 1.5);
    cliff.rotation.set(0.2, 0.6, 0.1);
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    addOutline(cliff, 0.03);
    root.add(cliff);

    const rockMaterial = this.toon(0x9aa0a8);
    const rng = mulberry32(21);
    for (let i = 0; i < 9; i += 1) {
      const x = -95 + rng() * 190;
      const z = -90 + rng() * 180;
      if (Math.hypot(x - 22, z + 26) < 20 || Math.hypot(x - 8, z - 10) < 22 || Math.hypot(x + 24, z - 18) < 10) {
        continue;
      }
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + rng() * 1.1, 0), rockMaterial);
      rock.position.set(x, this.heightAt(x, z) + 0.3, z);
      rock.rotation.set(rng() * 2, rng() * 2, rng() * 2);
      rock.scale.y = 0.7;
      rock.castShadow = true;
      rock.receiveShadow = true;
      root.add(rock);
    }
  }

  private buildWater(root: THREE.Group) {
    const material = this.toon(0x3fa9e0, { transparent: true, opacity: 0.86 });
    const water = new THREE.Mesh(new THREE.CircleGeometry(20, 48), material);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(1.2, 1, 1);
    water.position.set(8, 0.9, 10);
    water.receiveShadow = true;
    water.name = "Água";
    root.add(water);
    this.water = water;
    this.addRecord("agua", "Água", "mesh", water, "root", { material, materialName: "toon_agua" });
  }

  private buildVegetation(root: THREE.Group) {
    const group = new THREE.Group();
    group.name = "Vegetação";
    root.add(group);
    this.addRecord("vegetacao", "Vegetação", "group", group, "root");

    const trunkMaterial = this.toon(0x6b4a2f);
    const leafMaterials = [this.toon(0x2f6b3f), this.toon(0x3c7f4a), this.toon(0x4a9355)];
    const rng = mulberry32(7);

    for (let i = 0; i < 26; i += 1) {
      const x = -105 + rng() * 210;
      const z = -100 + rng() * 200;
      if (Math.hypot(x - 22, z + 26) < 24) continue;
      if (Math.hypot(x - 8, z - 10) < 26) continue;
      if (Math.hypot(x + 24, z - 18) < 10) continue;
      if (Math.abs(x) < 10 && z > 0 && z < 42) continue;

      const tree = new THREE.Group();
      const scale = 0.8 + rng() * 0.8;
      tree.scale.setScalar(scale);
      tree.position.set(x, this.heightAt(x, z), z);
      tree.rotation.y = rng() * Math.PI * 2;

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.8, 6), trunkMaterial);
      trunk.position.y = 1.4;
      trunk.castShadow = true;
      tree.add(trunk);

      for (let layer = 0; layer < 3; layer += 1) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(2.3 - layer * 0.5, 2.8, 7),
          leafMaterials[layer],
        );
        cone.position.y = 3.2 + layer * 1.15;
        cone.castShadow = true;
        addOutline(cone, 0.05);
        tree.add(cone);
      }

      group.add(tree);
      this.trees.push(tree);
    }
  }

  private buildCastle(root: THREE.Group) {
    const group = new THREE.Group();
    group.name = "Construções";
    group.position.set(22, this.heightAt(22, -26) - 0.6, -26);
    group.scale.setScalar(1.2);
    root.add(group);
    this.addRecord("construcoes", "Construções", "group", group, "root");

    const stone = this.toon(STONE);
    const stoneDark = this.toon(STONE_DARK);
    const roof = this.toon(ROOF);
    const gold = new THREE.MeshBasicMaterial({ color: 0xffd36e });
    const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xffd98a });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(12, 20, 10, 10), this.toon(0x8f978a));
    base.position.y = -1;
    base.castShadow = true;
    base.receiveShadow = true;
    addOutline(base, 0.02);
    group.add(base);

    const keep = new THREE.Mesh(new THREE.BoxGeometry(6.4, 10, 6.4), stone);
    keep.position.y = 9;
    keep.castShadow = true;
    keep.receiveShadow = true;
    addOutline(keep, 0.02);
    group.add(keep);

    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 5.4, 4), roof);
    keepRoof.position.y = 16.7;
    keepRoof.rotation.y = Math.PI / 4;
    keepRoof.castShadow = true;
    addOutline(keepRoof, 0.02);
    group.add(keepRoof);

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 5), stoneDark);
    flagPole.position.y = 21;
    group.add(flagPole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), gold);
    flag.position.set(0.8, 21.6, 0);
    group.add(flag);

    const towerPositions: Array<[number, number]> = [
      [-7.4, -7.4],
      [7.4, -7.4],
      [-7.4, 7.4],
      [7.4, 7.4],
    ];
    towerPositions.forEach(([x, z], index) => {
      const height = index === 0 || index === 3 ? 11 : 9;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, height, 8), stone);
      tower.position.set(x, 4 + height / 2, z);
      tower.castShadow = true;
      tower.receiveShadow = true;
      addOutline(tower, 0.025);
      group.add(tower);

      const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4, 8), roof);
      towerRoof.position.set(x, 4 + height + 2, z);
      towerRoof.castShadow = true;
      addOutline(towerRoof, 0.025);
      group.add(towerRoof);

      const window = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.2), windowMaterial);
      window.position.set(x, 4 + height * 0.6, z + 1.85);
      group.add(window);
    });

    const wallGeometry = new THREE.BoxGeometry(16.5, 3.4, 1.2);
    const wallZ = new THREE.Mesh(wallGeometry, stoneDark);
    wallZ.position.set(0, 5.2, 8.2);
    wallZ.castShadow = true;
    wallZ.receiveShadow = true;
    group.add(wallZ);
    const wallZ2 = wallZ.clone();
    wallZ2.position.z = -8.2;
    group.add(wallZ2);
    const wallX = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.4, 16.5), stoneDark);
    wallX.position.set(8.2, 5.2, 0);
    wallX.castShadow = true;
    group.add(wallX);
    const wallX2 = wallX.clone();
    wallX2.position.x = -8.2;
    group.add(wallX2);

    const gate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.6), this.toon(0x39414d));
    gate.position.set(0, 3.4, 8.75);
    group.add(gate);

    for (let i = 0; i < 4; i += 1) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.25), windowMaterial);
      window.position.set(-2 + i * 1.35, 9.5, 3.28);
      group.add(window);
    }

    const waterfallMaterial = new THREE.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.82 });
    for (let i = 0; i < 2; i += 1) {
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 10), waterfallMaterial);
      fall.position.set(-5 + i * 9.5, 0.5, 9.4);
      group.add(fall);
      this.waterfalls.push(fall);
    }
  }

  private buildCharacter(root: THREE.Group) {
    const group = new THREE.Group();
    group.name = "Jogador";
    group.position.set(-18, this.heightAt(-18, 20), 20);
    group.scale.setScalar(1.9);
    const dx = 22 - group.position.x;
    const dz = -26 - group.position.z;
    group.rotation.y = Math.atan2(dx, dz);
    root.add(group);
    this.addRecord("jogador", "Jogador", "group", group, "root");

    const cloth = this.toon(CLOTH);
    const clothDark = this.toon(CLOTH_DARK);
    const skin = this.toon(SKIN);
    const hair = this.toon(HAIR);
    const boot = this.toon(0x0f131c);

    const legs: Array<[number, number]> = [
      [-0.32, 0.35],
      [0.32, -0.35],
    ];
    legs.forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.1, 4, 8), clothDark);
      leg.position.set(x, 0.95, z);
      leg.castShadow = true;
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.7), boot);
      foot.position.set(x, 0.28, z + 0.14);
      foot.castShadow = true;
      group.add(foot);
    });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 1.1, 6, 10), cloth);
    torso.position.y = 2.25;
    torso.castShadow = true;
    addOutline(torso, 0.04);
    group.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 6, 12), clothDark);
    collar.position.y = 2.95;
    collar.rotation.x = Math.PI / 2;
    group.add(collar);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 16), skin);
    head.position.y = 3.42;
    head.castShadow = true;
    addOutline(head, 0.03);
    group.add(head);

    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair);
    hairCap.position.y = 3.5;
    hairCap.rotation.x = -0.16;
    group.add(hairCap);

    const spikes: Array<[number, number, number, number]> = [
      [-0.34, 3.82, 0.1, -0.5],
      [0.02, 3.95, 0.16, 0.1],
      [0.34, 3.84, 0.08, 0.6],
      [-0.16, 3.9, -0.28, -0.2],
      [0.2, 3.88, -0.3, 0.3],
      [0, 3.86, 0.42, 0],
    ];
    spikes.forEach(([x, y, z, tilt]) => {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 5), hair);
      spike.position.set(x, y, z);
      spike.rotation.set(tilt * 0.5, 0, tilt);
      group.add(spike);
    });

    const arms: Array<[number, number]> = [
      [-0.68, 0.1],
      [0.68, -0.1],
    ];
    arms.forEach(([x, z]) => {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.05, 4, 8), cloth);
      arm.position.set(x, 2.3, z);
      arm.rotation.z = x > 0 ? -0.12 : 0.12;
      arm.castShadow = true;
      group.add(arm);
    });

    const capeGeometry = new THREE.PlaneGeometry(1.9, 2.7, 8, 10);
    const capeMaterial = this.toon(CLOTH_DARK, { side: THREE.DoubleSide });
    const cape = new THREE.Mesh(capeGeometry, capeMaterial);
    cape.position.set(0, 2.15, -0.52);
    cape.rotation.x = 0.16;
    cape.castShadow = true;
    group.add(cape);
    this.cape = cape;
    this.capeBase = Float32Array.from(capeGeometry.attributes.position.array);
  }

  private buildCameraNode(root: THREE.Group) {
    root.add(this.camera);
    this.addRecord("camera", "Câmera", "camera", this.camera, "root", { camera: this.camera });
  }

  private buildSkyDetails(_root: THREE.Group) {
    const env = this.nodes.get("ambiente")?.object;
    if (!env) return;

    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(16, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }),
    );
    sunDisc.position.set(110, 150, -240);
    sunDisc.lookAt(0, 0, 0);
    sunDisc.userData.noSelect = true;
    env.add(sunDisc);

    const moonCanvas = document.createElement("canvas");
    moonCanvas.width = 128;
    moonCanvas.height = 128;
    const moonContext = moonCanvas.getContext("2d");
    if (moonContext) {
      const gradient = moonContext.createRadialGradient(64, 64, 8, 64, 64, 64);
      gradient.addColorStop(0, "rgba(220, 240, 255, 0.75)");
      gradient.addColorStop(0.5, "rgba(190, 222, 255, 0.22)");
      gradient.addColorStop(1, "rgba(190, 222, 255, 0)");
      moonContext.fillStyle = gradient;
      moonContext.fillRect(0, 0, 128, 128);
    }
    const moonGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(moonCanvas),
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    moonGlow.position.set(132, 104, -305);
    moonGlow.scale.set(150, 150, 1);
    env.add(moonGlow);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(26, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0xe4f1ff, fog: false }),
    );
    moon.position.set(132, 104, -305);
    env.add(moon);

    const rng = mulberry32(41);
    const cloudMaterial = this.toon(0xffffff, { emissive: 0x8fb7d9, emissiveIntensity: 0.15 });
    for (let i = 0; i < 9; i += 1) {
      const cloud = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 3);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.4 + rng() * 2.2, 12, 10), cloudMaterial);
        puff.position.set(p * 3.1 - puffs * 1.4, rng() * 1.4, rng() * 1.6);
        puff.scale.y = 0.66;
        cloud.add(puff);
      }
      cloud.position.set(-120 + rng() * 240, 34 + rng() * 26, -90 - rng() * 70);
      cloud.userData.drift = 0.4 + rng() * 0.8;
      cloud.userData.baseX = cloud.position.x;
      env.add(cloud);
      this.clouds.push(cloud);
    }

    const mountainMaterial = this.toon(0x8fa8bd);
    const snowMaterial = this.toon(0xf2f8ff);
    const mountainRng = mulberry32(13);
    for (let i = 0; i < 7; i += 1) {
      const height = 26 + mountainRng() * 30;
      const mountain = new THREE.Mesh(new THREE.ConeGeometry(height * 0.9, height, 5), mountainMaterial);
      mountain.position.set(-190 + i * 62 + mountainRng() * 20, height / 2 - 4, -150 - mountainRng() * 40);
      mountain.rotation.y = mountainRng() * Math.PI;
      env.add(mountain);

      const snow = new THREE.Mesh(new THREE.ConeGeometry(height * 0.28, height * 0.3, 5), snowMaterial);
      snow.position.copy(mountain.position);
      snow.position.y += height * 0.36;
      snow.rotation.y = mountain.rotation.y;
      env.add(snow);
    }
  }

  start() {
    if (this.frameId) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      const delta = Math.max(0, now - this.lastTime);
      this.lastTime = now;
      this.tick(delta);
      this.renderer.render(this.scene, this.activeCamera);
      this.frameSamples.push(delta);
      if (this.frameSamples.length > 90) this.frameSamples.shift();
      const cpu = this.cpuSamples.length
        ? this.cpuSamples.reduce((sum, value) => sum + value, 0) / this.cpuSamples.length
        : 0;
      this.cpuSamples = [];
      if (now - this.lastStatsAt > 250) {
        this.lastStatsAt = now;
        const avgFrame = this.frameSamples.reduce((sum, value) => sum + value, 0) / this.frameSamples.length;
        const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        this.callbacks.onStats?.({
          fps: Math.round(1000 / Math.max(avgFrame, 0.001)),
          cpuMs: Number(cpu.toFixed(1)),
          gpuMs: Number(Math.max(0, avgFrame - cpu).toFixed(1)),
          triangles: this.renderer.info.render.triangles,
          drawCalls: this.renderer.info.render.calls,
          memoryUsed: memory ? Math.round(memory.usedJSHeapSize / 1048576) : 0,
          memoryTotal: 2048,
        });
      }
      this.frameId = requestAnimationFrame(loop);
    };
    this.frameId = requestAnimationFrame(loop);
  }

  private tick(delta: number) {
    const t0 = performance.now();
    if (!this.paused) this.elapsed += delta / 1000;
    const time = this.elapsed;

    if (this.animFlags.clouds) {
      this.clouds.forEach((cloud) => {
        cloud.position.x =
          (cloud.userData.baseX as number) + Math.sin(time * 0.06 + (cloud.userData.drift as number) * 5) * 12;
      });
    }
    if (this.water && this.animFlags.water) {
      this.water.position.y = 0.9 + Math.sin(time * 0.9) * 0.05;
      this.waterfalls.forEach((fall, index) => {
        (fall.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(time * 3 + index) * 0.18;
      });
    }
    if (this.animFlags.trees) {
      this.trees.forEach((tree, index) => {
        tree.rotation.z = Math.sin(time * 0.7 + index * 0.9) * 0.018;
      });
    }
    if (this.cape && this.capeBase && this.animFlags.cape) {
      const position = this.cape.geometry.attributes.position;
      for (let i = 0; i < position.count; i += 1) {
        const bx = this.capeBase[i * 3];
        const by = this.capeBase[i * 3 + 1];
        const falloff = THREE.MathUtils.clamp((1.35 - by) / 2.7, 0, 1);
        position.setZ(i, Math.sin(time * 2.2 + by * 2.4 + bx * 1.6) * 0.16 * falloff);
      }
      position.needsUpdate = true;
      this.cape.geometry.computeVertexNormals();
    }

    this.orbit.update();
    this.updateSelectionHelper();
    this.cpuSamples.push(performance.now() - t0);
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const width = Math.max(1, parent.clientWidth);
    const height = Math.max(1, parent.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const aspect = width / height;
    const frustum = 46;
    this.orthoCamera.left = -frustum * aspect;
    this.orthoCamera.right = frustum * aspect;
    this.orthoCamera.top = frustum;
    this.orthoCamera.bottom = -frustum;
    this.orthoCamera.updateProjectionMatrix();
  }

  private capture(): Snapshot {
    const nodes: Record<string, SnapshotNode> = {};
    const materials: Record<string, string> = {};
    this.nodes.forEach((record) => {
      nodes[record.id] = {
        position: record.object.position.toArray() as [number, number, number],
        rotation: [record.object.rotation.x, record.object.rotation.y, record.object.rotation.z],
        scale: record.object.scale.toArray() as [number, number, number],
        visible: record.object.visible,
      };
      if (record.material) materials[record.id] = `#${record.material.color.getHexString()}`;
    });
    return {
      nodes,
      light: {
        color: `#${this.sun.color.getHexString()}`,
        intensity: this.sun.intensity,
        angle: this.sun.shadow.radius / 10,
        shadows: this.sun.castShadow,
      },
      environment: {
        energy: this.hemi.intensity,
        skyColor: `#${(this.skyMaterial.uniforms.bottomColor.value as THREE.Color).getHexString()}`,
      },
      materials,
    };
  }

  private restore(snapshot: Snapshot) {
    this.nodes.forEach((record) => {
      const node = snapshot.nodes[record.id];
      if (!node) return;
      record.object.position.fromArray(node.position);
      record.object.rotation.set(node.rotation[0], node.rotation[1], node.rotation[2]);
      record.object.scale.fromArray(node.scale);
      record.object.visible = node.visible;
      if (record.material && snapshot.materials[record.id]) {
        record.material.color.set(snapshot.materials[record.id]);
      }
    });
    this.sun.color.set(snapshot.light.color);
    this.sun.intensity = snapshot.light.intensity;
    this.sun.shadow.radius = snapshot.light.angle * 10;
    this.sun.castShadow = snapshot.light.shadows;
    this.hemi.intensity = snapshot.environment.energy;
    const sky = new THREE.Color(snapshot.environment.skyColor);
    (this.skyMaterial.uniforms.bottomColor.value as THREE.Color).copy(sky);
    (this.skyMaterial.uniforms.topColor.value as THREE.Color).copy(sky).offsetHSL(0, 0.08, -0.2);
    this.fog.color.copy(sky);
    this.callbacks.onTreeChange?.();
    this.callbacks.onSelectionChange?.(this.getSelection());
  }

  private pushHistory() {
    const snapshot = this.capture();
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snapshot);
    if (this.history.length > 60) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.callbacks.onHistory?.(this.historyIndex > 0, false);
  }

  private resetHistory() {
    this.history = [this.capture()];
    this.historyIndex = 0;
    this.callbacks.onHistory?.(false, false);
  }

  undo() {
    if (this.historyIndex <= 0) return;
    this.historyIndex -= 1;
    this.restore(this.history[this.historyIndex]);
    this.callbacks.onHistory?.(this.historyIndex > 0, this.historyIndex < this.history.length - 1);
    this.log("Desfazer", "info");
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.historyIndex += 1;
    this.restore(this.history[this.historyIndex]);
    this.callbacks.onHistory?.(this.historyIndex > 0, this.historyIndex < this.history.length - 1);
    this.log("Refazer", "info");
  }

  getTree(): TreeNode {
    const build = (id: string): TreeNode => {
      const record = this.nodes.get(id)!;
      return {
        id: record.id,
        name: record.name,
        type: record.type,
        visible: record.object.visible,
        expandable: record.children.length > 0,
        children: record.children.map(build),
      };
    };
    return build("root");
  }

  getSelection(): SelectionInfo | null {
    if (!this.selectedId) return null;
    const record = this.nodes.get(this.selectedId);
    if (!record) return null;
    const info: SelectionInfo = {
      id: record.id,
      name: record.name,
      type: record.type,
      visible: record.object.visible,
      position: [
        Number(record.object.position.x.toFixed(2)),
        Number(record.object.position.y.toFixed(2)),
        Number(record.object.position.z.toFixed(2)),
      ],
      rotation: [
        Number(THREE.MathUtils.radToDeg(record.object.rotation.x).toFixed(1)),
        Number(THREE.MathUtils.radToDeg(record.object.rotation.y).toFixed(1)),
        Number(THREE.MathUtils.radToDeg(record.object.rotation.z).toFixed(1)),
      ],
      scale: [
        Number(record.object.scale.x.toFixed(2)),
        Number(record.object.scale.y.toFixed(2)),
        Number(record.object.scale.z.toFixed(2)),
      ],
    };
    if (record.material) info.materialColor = `#${record.material.color.getHexString()}`;
    if (record.light) {
      info.light = {
        color: `#${record.light.color.getHexString()}`,
        intensity: record.light.intensity,
        angle: record.light.shadow.radius / 10,
        shadows: record.light.castShadow,
      };
    }
    if (record.type === "sky" || record.type === "fog" || record.type === "root" || record.type === "light") {
      info.environment = {
        energy: this.hemi.intensity,
        skyColor: `#${(this.skyMaterial.uniforms.bottomColor.value as THREE.Color).getHexString()}`,
        fogNear: this.fog.near,
        fogFar: this.fog.far,
        fogColor: `#${this.fog.color.getHexString()}`,
      };
    }
    if (record.camera) info.camera = { fov: record.camera.fov };
    return info;
  }

  select(id: string | null) {
    this.selectedId = id;
    this.disposeSelectionHelper();
    const record = id ? this.nodes.get(id) : undefined;
    if (record && (record.type === "mesh" || record.type === "group") && !this.playing) {
      const box = new THREE.Box3().setFromObject(record.object);
      const size = box.getSize(new THREE.Vector3());
      if (Math.max(size.x, size.y, size.z) <= 30) {
        this.selectionHelper = new THREE.BoxHelper(record.object, 0x2f81f7);
        this.scene.add(this.selectionHelper);
      }
    }
    if (
      record &&
      this.tool !== "select" &&
      record.type !== "camera" &&
      record.type !== "root" &&
      record.type !== "sky" &&
      record.type !== "fog"
    ) {
      this.transform.attach(record.object);
    } else {
      this.transform.detach();
    }
    this.transformHelper.visible = !!record && this.tool !== "select" && !this.playing;
    this.callbacks.onSelectionChange?.(this.getSelection());
    if (record) this.log(`Selecionado: ${record.name}`, "info");
  }

  private pick(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.activeCamera);
    const hits = raycaster.intersectObjects(this.scene.children, true);
    for (const hit of hits) {
      let current: THREE.Object3D | null = hit.object;
      while (current) {
        if (current.userData.noSelect || current.userData.isOutline || current.userData.isHelper) break;
        const id = this.objectToNode.get(current.uuid);
        if (id) {
          this.select(id);
          return;
        }
        current = current.parent;
      }
    }
    this.select(null);
  }

  private updateSelectionHelper() {
    if (this.selectionHelper instanceof THREE.BoxHelper) this.selectionHelper.update();
  }

  private disposeSelectionHelper() {
    if (!this.selectionHelper) return;
    this.scene.remove(this.selectionHelper);
    if (this.selectionHelper instanceof THREE.BoxHelper) this.selectionHelper.geometry.dispose();
    this.selectionHelper = null;
  }

  setTransform(
    id: string,
    patch: {
      position?: [number, number, number];
      rotation?: [number, number, number];
      scale?: [number, number, number];
    },
  ) {
    const record = this.nodes.get(id);
    if (!record) return;
    if (patch.position) record.object.position.fromArray(patch.position);
    if (patch.rotation) {
      record.object.rotation.set(
        THREE.MathUtils.degToRad(patch.rotation[0]),
        THREE.MathUtils.degToRad(patch.rotation[1]),
        THREE.MathUtils.degToRad(patch.rotation[2]),
      );
    }
    if (patch.scale) record.object.scale.fromArray(patch.scale);
    this.updateSelectionHelper();
    this.callbacks.onTransform?.(this.getSelection());
    this.pushHistory();
  }

  setVisible(id: string, visible: boolean) {
    const record = this.nodes.get(id);
    if (!record) return;
    record.object.visible = visible;
    if (record.type === "fog") this.scene.fog = visible ? this.fog : null;
    this.callbacks.onTreeChange?.();
    this.callbacks.onSelectionChange?.(this.getSelection());
    this.pushHistory();
  }

  setMaterialColor(id: string, color: string) {
    const record = this.nodes.get(id);
    if (!record?.material) return;
    record.material.color.set(color);
    this.callbacks.onSelectionChange?.(this.getSelection());
    this.pushHistory();
  }

  setLight(patch: { color?: string; intensity?: number; angle?: number; shadows?: boolean }) {
    if (patch.color) this.sun.color.set(patch.color);
    if (typeof patch.intensity === "number") this.sun.intensity = patch.intensity;
    if (typeof patch.angle === "number") this.sun.shadow.radius = patch.angle * 10;
    if (typeof patch.shadows === "boolean") this.sun.castShadow = patch.shadows;
    this.callbacks.onSelectionChange?.(this.getSelection());
    this.pushHistory();
  }

  setEnvironment(patch: {
    energy?: number;
    skyColor?: string;
    fogNear?: number;
    fogFar?: number;
    fogColor?: string;
  }) {
    if (typeof patch.energy === "number") this.hemi.intensity = patch.energy;
    if (patch.skyColor) {
      const color = new THREE.Color(patch.skyColor);
      (this.skyMaterial.uniforms.bottomColor.value as THREE.Color).copy(color);
      (this.skyMaterial.uniforms.topColor.value as THREE.Color).copy(color).offsetHSL(0, 0.08, -0.2);
      this.fog.color.copy(color);
    }
    if (typeof patch.fogNear === "number") this.fog.near = patch.fogNear;
    if (typeof patch.fogFar === "number") this.fog.far = patch.fogFar;
    if (patch.fogColor) this.fog.color.set(patch.fogColor);
    this.callbacks.onSelectionChange?.(this.getSelection());
    this.pushHistory();
  }

  setFov(fov: number) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.callbacks.onSelectionChange?.(this.getSelection());
    this.pushHistory();
  }

  setTool(tool: ToolMode) {
    this.tool = tool;
    if (tool === "select") {
      this.transform.detach();
      this.transformHelper.visible = false;
    } else {
      this.transform.setMode(tool);
      const record = this.selectedId ? this.nodes.get(this.selectedId) : undefined;
      if (record && record.type !== "camera" && record.type !== "root") {
        this.transform.attach(record.object);
        this.transformHelper.visible = !this.playing;
      }
    }
  }

  setSpace(space: "world" | "local") {
    this.transform.space = space;
  }

  setSnap(enabled: boolean, step: number) {
    this.transform.translationSnap = enabled ? step : null;
    this.transform.rotationSnap = enabled ? THREE.MathUtils.degToRad(15) : null;
    this.transform.scaleSnap = enabled ? 0.1 : null;
  }

  setShading(mode: ShadingMode) {
    this.shading = mode;
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object.userData.isOutline || object.userData.noSelect) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (!(material instanceof THREE.MeshToonMaterial)) return;
        material.wireframe = mode === "wireframe";
        if (mode === "solid") {
          material.emissive.copy(material.color).multiplyScalar(0.6);
          material.emissiveIntensity = 1;
        } else {
          material.emissive.setHex(0x000000);
        }
      });
    });
  }

  setGrid(visible: boolean) {
    this.gridVisible = visible;
    this.grid.visible = visible && !this.playing;
  }

  setCameraMode(mode: CameraMode) {
    if (mode === this.cameraMode) return;
    this.cameraMode = mode;
    const previous = this.activeCamera;
    const target = this.orbit.target.clone();
    if (mode === "perspective") {
      this.camera.position.copy(previous.position);
      this.activeCamera = this.camera;
    } else {
      this.orthoCamera.position.copy(target).add(new THREE.Vector3(0, 62, 92));
      this.activeCamera = this.orthoCamera;
    }
    this.orbit.dispose();
    this.orbit = new OrbitControls(this.activeCamera, this.canvas);
    this.orbit.target.copy(target);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.minDistance = 6;
    this.orbit.maxDistance = 180;
    this.orbit.maxPolarAngle = 1.52;
    this.orbit.addEventListener("change", () => this.emitZoom());
    this.orbit.update();
    (this.transform as unknown as { camera: THREE.Camera }).camera = this.activeCamera;
    this.initialCameraDistance = this.activeCamera.position.distanceTo(target);
    this.resize();
    this.emitZoom();
  }

  resetCamera() {
    this.activeCamera.position.set(2, 15, 46);
    this.orbit.target.set(0, 9, -10);
    this.orbit.update();
    this.initialCameraDistance = this.activeCamera.position.distanceTo(this.orbit.target);
    this.emitZoom();
    this.log("Câmera reposicionada", "info");
  }

  getZoom() {
    const distance = this.activeCamera.position.distanceTo(this.orbit.target);
    if (this.cameraMode === "orthographic") return Math.round(this.orthoCamera.zoom * 100);
    return Math.round((this.initialCameraDistance / Math.max(distance, 0.001)) * 100);
  }

  private emitZoom() {
    const now = performance.now();
    if (now - this.lastZoomAt < 100) return;
    this.lastZoomAt = now;
    this.callbacks.onZoom?.(this.getZoom());
  }

  play() {
    this.playing = true;
    this.paused = false;
    this.grid.visible = false;
    this.transformHelper.visible = false;
    if (this.selectionHelper) this.selectionHelper.visible = false;
    this.callbacks.onPlayingChange?.(true, false);
    this.log("Executando cena", "info");
  }

  pause() {
    if (!this.playing) return;
    this.paused = true;
    this.callbacks.onPlayingChange?.(true, true);
    this.log("Cena pausada", "info");
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this.elapsed = 0;
    this.grid.visible = this.gridVisible;
    if (this.selectionHelper) this.selectionHelper.visible = true;
    this.transformHelper.visible = this.tool !== "select" && !!this.selectedId;
    this.callbacks.onPlayingChange?.(false, false);
    this.log("Cena parada", "info");
  }

  getPlaying() {
    return { playing: this.playing, paused: this.paused };
  }

  addObject(kind: "cube" | "sphere" | "light" | "empty") {
    const root = this.nodes.get("root");
    if (!root) return;
    const id = `obj_${(this.nodeCounter += 1)}`;
    const baseName = kind === "cube" ? "Cubo" : kind === "sphere" ? "Esfera" : kind === "light" ? "Luz" : "Vazio";
    const count = Array.from(this.nodes.values()).filter((record) => record.name.startsWith(baseName)).length;
    const name = count ? `${baseName} ${count + 1}` : baseName;
    const target = this.orbit.target;
    let object: THREE.Object3D;
    let type: NodeType = "mesh";
    let material: THREE.MeshToonMaterial | undefined;
    let light: THREE.DirectionalLight | undefined;

    if (kind === "light") {
      const directional = new THREE.DirectionalLight(0xfff1d8, 1.6);
      directional.position.set(target.x + 8, target.y + 12, target.z + 8);
      directional.castShadow = true;
      directional.shadow.mapSize.set(1024, 1024);
      directional.shadow.normalBias = 0.04;
      this.scene.add(directional);
      this.scene.add(directional.target);
      object = directional;
      type = "light";
      light = directional;
    } else if (kind === "empty") {
      object = new THREE.Group();
      object.position.set(target.x + 2, this.heightAt(target.x + 2, target.z + 2), target.z + 2);
      type = "group";
    } else {
      const geometry =
        kind === "cube" ? new THREE.BoxGeometry(2, 2, 2) : new THREE.SphereGeometry(1.2, 20, 16);
      const palette = [0xe06c5a, 0x5aa9e0, 0x8bc46a, 0xd9b45a, 0x9d7fe0];
      const color = palette[count % palette.length];
      material = this.toon(color);
      const mesh = new THREE.Mesh(geometry, material);
      const spawnX = target.x + 2;
      const spawnZ = target.z + 2;
      mesh.position.set(spawnX, this.heightAt(spawnX, spawnZ) + 1.2, spawnZ);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      addOutline(mesh, 0.03);
      object = mesh;
      type = "mesh";
    }

    object.name = name;
    root.object.add(object);
    this.addRecord(id, name, type, object, "root", {
      material,
      materialName: material ? `toon_${name.toLowerCase().replace(/\s+/g, "_")}` : undefined,
      light,
    });
    this.callbacks.onTreeChange?.();
    this.select(id);
    this.resetHistory();
    this.log(`Objeto adicionado: ${name}`, "info");
  }

  private disposeObject(object: THREE.Object3D) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => material.dispose());
      }
    });
  }

  deleteSelected() {
    const id = this.selectedId;
    if (!id) return;
    if (id === "root" || id === "camera") {
      this.log("Este nó não pode ser removido", "warn");
      return;
    }
    const record = this.nodes.get(id);
    if (!record) return;

    const ids: string[] = [];
    const collect = (nodeId: string) => {
      ids.push(nodeId);
      this.nodes.get(nodeId)?.children.forEach(collect);
    };
    collect(id);
    ids.forEach((nodeId) => {
      const node = this.nodes.get(nodeId);
      if (!node) return;
      if (node.parentId) {
        const parent = this.nodes.get(node.parentId);
        if (parent) parent.children = parent.children.filter((child) => child !== nodeId);
      }
      node.object.parent?.remove(node.object);
      this.nodes.delete(nodeId);
      this.objectToNode.delete(node.object.uuid);
    });
    this.disposeObject(record.object);
    this.selectedId = null;
    this.disposeSelectionHelper();
    this.transform.detach();
    this.callbacks.onTreeChange?.();
    this.callbacks.onSelectionChange?.(null);
    this.resetHistory();
    this.log(`Removido: ${record.name}`, "info");
  }

  duplicateSelected() {
    const id = this.selectedId;
    if (!id) return;
    const record = this.nodes.get(id);
    if (!record || record.type === "camera" || record.type === "root" || record.type === "sky" || record.type === "fog") {
      return;
    }
    const clone = record.object.clone(true);
    clone.position.x += 3;
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        const copies = materials.map((material) => material.clone());
        child.material = Array.isArray(child.material) ? copies : copies[0];
      }
    });
    const newId = `obj_${(this.nodeCounter += 1)}`;
    const name = `${record.name} (cópia)`;
    record.object.parent?.add(clone);
    this.addRecord(newId, name, record.type, clone, record.parentId);
    this.callbacks.onTreeChange?.();
    this.select(newId);
    this.resetHistory();
    this.log(`Duplicado: ${record.name}`, "info");
  }

  getAssets(): AssetFolder[] {
    const models: AssetItem[] = [];
    const materials: AssetItem[] = [];
    const textures: AssetItem[] = [
      { id: "tex_gradient", name: "gradiente_toon", kind: "texture" },
      { id: "tex_sky", name: "ceu_gradiente", kind: "texture" },
    ];
    this.nodes.forEach((record) => {
      if (record.type === "mesh" || (record.type === "group" && record.id !== "ambiente")) {
        models.push({
          id: `model_${record.id}`,
          name: `${record.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_")}.mesh`,
          kind: "model",
          nodeId: record.id,
        });
      }
      if (record.material && record.materialName) {
        materials.push({
          id: `mat_${record.id}`,
          name: record.materialName,
          kind: "material",
          nodeId: record.id,
        });
      }
    });
    return [
      {
        id: "cenas",
        name: "Cenas",
        items: [{ id: "scene_main", name: "cena_principal.pixel", kind: "scene", nodeId: "root" }],
      },
      { id: "modelos", name: "Modelos", items: models },
      { id: "materiais", name: "Materiais", items: materials },
      { id: "texturas", name: "Texturas", items: textures },
    ];
  }

  getAnimations(): AnimationInfo[] {
    return [
      { id: "clouds", name: "Nuvens", description: "Deriva suave das nuvens", enabled: this.animFlags.clouds },
      { id: "water", name: "Água", description: "Ondulação da superfície", enabled: this.animFlags.water },
      { id: "trees", name: "Vegetação", description: "Balanço das árvores", enabled: this.animFlags.trees },
      { id: "cape", name: "Capa", description: "Movimento da capa do jogador", enabled: this.animFlags.cape },
    ];
  }

  toggleAnimation(id: string) {
    this.animFlags[id] = !this.animFlags[id];
    this.callbacks.onAnimations?.(this.getAnimations());
    this.log(`Animação ${this.animFlags[id] ? "ativada" : "desativada"}: ${id}`, "info");
  }

  getStats(): EngineStats {
    const avgFrame = this.frameSamples.length
      ? this.frameSamples.reduce((sum, value) => sum + value, 0) / this.frameSamples.length
      : 16.7;
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: Math.round(1000 / Math.max(avgFrame, 0.001)),
      cpuMs: 0,
      gpuMs: 0,
      triangles: this.renderer.info.render.triangles,
      drawCalls: this.renderer.info.render.calls,
      memoryUsed: memory ? Math.round(memory.usedJSHeapSize / 1048576) : 0,
      memoryTotal: 2048,
    };
  }

  getLogs() {
    return this.logs;
  }

  getRendererName() {
    const gl = this.renderer.getContext();
    return gl instanceof WebGL2RenderingContext ? "WebGL 2" : "WebGL 1";
  }

  runCommand(input: string) {
    const parts = input.trim().split(/\s+/);
    const command = (parts[0] ?? "").toLowerCase();
    const argument = parts[1]?.toLowerCase();
    switch (command) {
      case "help":
        this.log("Comandos: play, pause, stop, select <nome>, add cube|sphere|light, delete, grid on|off, wireframe, stats", "info");
        break;
      case "play":
        this.play();
        break;
      case "pause":
        this.pause();
        break;
      case "stop":
        this.stop();
        break;
      case "select": {
        const term = parts.slice(1).join(" ").toLowerCase();
        const found = Array.from(this.nodes.values()).find((record) => record.name.toLowerCase().includes(term));
        if (found) this.select(found.id);
        else this.log(`Nó não encontrado: ${term || "(vazio)"}`, "warn");
        break;
      }
      case "add":
        if (argument === "cube" || argument === "sphere" || argument === "light") {
          this.addObject(argument);
        } else {
          this.log("Uso: add cube|sphere|light", "warn");
        }
        break;
      case "delete":
        this.deleteSelected();
        break;
      case "grid":
        this.setGrid(argument !== "off");
        this.log(`Grade ${argument === "off" ? "oculta" : "visível"}`, "info");
        break;
      case "wireframe":
        this.setShading(this.shading === "wireframe" ? "shaded" : "wireframe");
        this.log(`Sombreamento: ${this.shading}`, "info");
        break;
      case "stats": {
        const stats = this.getStats();
        this.log(`${stats.fps} FPS · ${stats.triangles} triângulos · ${stats.drawCalls} chamadas`, "info");
        break;
      }
      default:
        this.log(`Comando desconhecido: ${command || "(vazio)"}`, "warn");
    }
  }

  log(message: string, level: LogEntry["level"] = "info") {
    this.logSeq += 1;
    const entry: LogEntry = {
      id: this.logSeq,
      time: new Date().toLocaleTimeString("pt-BR", { hour12: false }),
      level,
      message,
    };
    this.logs.push(entry);
    if (this.logs.length > 300) this.logs.shift();
    this.callbacks.onLog?.(entry);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.transform.dispose();
    this.orbit.dispose();
    this.disposeSelectionHelper();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
  }
}
