import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js";
import { ColladaLoader } from "three/examples/jsm/loaders/ColladaLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { ModelAssetStats } from "./types";

export const MODEL_EXTENSIONS = ["fbx", "obj", "dae", "gltf", "glb", "stl"] as const;
const MODEL_MAX_SIZE = 10000;

export type ModelUnits = "auto" | "meters" | "centimeters" | "millimeters" | "inches" | "feet";
export type ModelAnchor = "base" | "center" | "keep";

export interface ModelImportOptions {
  units?: ModelUnits;
  anchor?: ModelAnchor;
}

const UNIT_FACTORS: Record<Exclude<ModelUnits, "auto">, number> = {
  meters: 1,
  centimeters: 0.01,
  millimeters: 0.001,
  inches: 0.0254,
  feet: 0.3048,
};

export const MODEL_UNIT_LABELS: Record<ModelUnits, string> = {
  auto: "Automático (metros)",
  meters: "Metros (m)",
  centimeters: "Centímetros (cm)",
  millimeters: "Milímetros (mm)",
  inches: "Polegadas (in)",
  feet: "Pés (ft)",
};

/**
 * Returns the factor that converts the asset's authored units to meters.
 * glTF/GLB and DAE are already converted by their loaders; FBX exposes its
 * unit scale in metadata. OBJ/STL carry no unit, so they are assumed meters
 * instead of guessing from the bounding box (guessing made props miniature).
 */
export function modelUnitScale(
  format: string | undefined,
  fbxUnitScaleFactor: number | undefined,
  units: ModelUnits = "auto",
): number {
  if (units !== "auto") return UNIT_FACTORS[units];
  const kind = format?.toLocaleLowerCase();
  if (kind === "fbx" && Number.isFinite(fbxUnitScaleFactor) && (fbxUnitScaleFactor ?? 0) > 0) {
    return (fbxUnitScaleFactor as number) / 100;
  }
  return 1;
}

export function modelAutoScale(
  dimensions?: [number, number, number] | null,
  options: { format?: string; fbxUnitScaleFactor?: number; units?: ModelUnits } = {},
): number {
  const [x = 0, y = 0, z = 0] = dimensions ?? [];
  const max = Math.max(x, y, z);
  if (!Number.isFinite(max) || max <= 0) return 1;
  const unitScale = modelUnitScale(options.format, options.fbxUnitScaleFactor, options.units);
  const realSize = max * unitScale;
  if (realSize > MODEL_MAX_SIZE) return MODEL_MAX_SIZE / max;
  return unitScale;
}

export interface PreparedModel {
  fileName: string;
  format: string;
  dataUrl: string;
  sourceBytes: number;
  stats: ModelAssetStats;
  dimensions: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  center: [number, number, number];
  unitScale: number;
  unitLabel: string;
  animations: string[];
  rootName: string;
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  dispose: () => void;
}

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLocaleLowerCase() ?? "";
}

function normalizePath(value: string): string {
  let path = value.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the original value when it is not valid percent-encoding.
  }
  return path.replace(/\\/g, "/").replace(/^\.?\//, "").toLocaleLowerCase();
}

function baseName(value: string): string {
  return normalizePath(value).split("/").pop() ?? "";
}

function makeResourceMap(files: File[]): { map: Map<string, string>; revoke: () => void } {
  const map = new Map<string, string>();
  const urls: string[] = [];
  for (const file of files) {
    const url = URL.createObjectURL(file);
    urls.push(url);
    const path = normalizePath(file.webkitRelativePath || file.name);
    map.set(path, url);
    map.set(baseName(path), url);
  }
  return {
    map,
    revoke: () => urls.forEach((url) => URL.revokeObjectURL(url)),
  };
}

interface ResourceManager {
  manager: THREE.LoadingManager;
  idle: Promise<void>;
  flush: () => void;
}

function createManager(map: Map<string, string>): ResourceManager {
  const manager = new THREE.LoadingManager();
  let active = 0;
  let settled = false;
  let settle: () => void = () => undefined;
  const idle = new Promise<void>((resolve) => {
    settle = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
  });
  manager.onStart = () => {
    active = 0;
  };
  manager.onLoad = () => settle();
  const itemStart = manager.itemStart.bind(manager);
  const itemEnd = manager.itemEnd.bind(manager);
  manager.itemStart = (url) => {
    active += 1;
    itemStart(url);
  };
  manager.itemEnd = (url) => {
    active = Math.max(0, active - 1);
    itemEnd(url);
    if (active === 0) settle();
  };
  manager.setURLModifier((url) => {
    if (/^(data:|blob:|https?:|file:)/i.test(url)) return url;
    const path = normalizePath(url);
    return map.get(path) ?? map.get(baseName(path)) ?? url;
  });
  return { manager, idle, flush: () => { if (active === 0) settle(); } };
}

async function waitForResources(idle: Promise<void>): Promise<void> {
  await Promise.race([
    idle,
    new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
  ]);
}

function convertMaterial(source: THREE.Material, cache: Map<string, THREE.Material>): THREE.Material {
  if (
    source instanceof THREE.MeshStandardMaterial ||
    source instanceof THREE.MeshPhysicalMaterial ||
    source instanceof THREE.MeshBasicMaterial
  ) {
    return source;
  }
  const cached = cache.get(source.uuid);
  if (cached) return cached;
  const legacy = source as THREE.MeshPhongMaterial;
  const material = new THREE.MeshStandardMaterial({
    name: source.name,
    color: legacy.color ?? new THREE.Color(0xffffff),
    map: legacy.map ?? null,
    normalMap: legacy.normalMap ?? null,
    bumpMap: legacy.bumpMap ?? null,
    displacementMap: legacy.displacementMap ?? null,
    emissive: legacy.emissive ?? new THREE.Color(0x000000),
    emissiveMap: legacy.emissiveMap ?? null,
    alphaMap: legacy.alphaMap ?? null,
    aoMap: legacy.aoMap ?? null,
    lightMap: legacy.lightMap ?? null,
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    side: source.side,
    depthWrite: source.depthWrite,
    vertexColors: legacy.vertexColors ?? false,
    flatShading: legacy.flatShading ?? false,
    roughness: 0.72,
    metalness: 0.04,
  });
  material.userData = { ...source.userData };
  cache.set(source.uuid, material);
  return material;
}

function normalizeScene(scene: THREE.Object3D): void {
  const cache = new Map<string, THREE.Material>();
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (Array.isArray(child.material)) {
      child.material = child.material.map((material) => convertMaterial(material, cache));
    } else if (child.material) {
      child.material = convertMaterial(child.material, cache);
    }
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (!material) continue;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.map && (material.map.colorSpace = THREE.SRGBColorSpace);
        material.emissiveMap && (material.emissiveMap.colorSpace = THREE.SRGBColorSpace);
      } else if (material instanceof THREE.MeshBasicMaterial && material.map) {
        material.map.colorSpace = THREE.SRGBColorSpace;
      }
    }
  });
  scene.updateMatrixWorld(true);
}

function collectStats(scene: THREE.Object3D, animations: THREE.AnimationClip[]): ModelAssetStats {
  const materials = new Set<string>();
  const textures = new Set<THREE.Texture>();
  let nodes = 0;
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  let bones = 0;
  let skinnedMeshes = 0;

  scene.traverse((child) => {
    nodes += 1;
    if (child instanceof THREE.Bone) bones += 1;
    if (!(child instanceof THREE.Mesh)) return;
    meshes += 1;
    if (child instanceof THREE.SkinnedMesh) skinnedMeshes += 1;
    const position = child.geometry.getAttribute("position");
    if (position) vertices += position.count;
    const index = child.geometry.getIndex();
    triangles += Math.floor((index ? index.count : position?.count ?? 0) / 3);
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of list) {
      if (!material) continue;
      materials.add(material.uuid);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });

  return {
    nodes,
    meshes,
    vertices,
    triangles,
    materials: materials.size,
    textures: textures.size,
    bones,
    skinnedMeshes,
    animations: animations.length,
  };
}

async function parseEntry(file: File, files: File[], manager: THREE.LoadingManager): Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  const extension = extensionOf(file.name);
  if (extension === "glb" || extension === "gltf") {
    const loader = new GLTFLoader(manager);
    const data = extension === "glb" ? await file.arrayBuffer() : await file.text();
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>((resolve, reject) => {
      loader.parse(data, "", (result) => resolve(result as { scene: THREE.Group; animations: THREE.AnimationClip[] }), reject);
    });
    return { scene: gltf.scene, clips: gltf.animations ?? [] };
  }

  if (extension === "fbx") {
    const loader = new FBXLoader(manager);
    const group = loader.parse(await file.arrayBuffer(), "");
    return { scene: group, clips: group.animations ?? [] };
  }

  if (extension === "dae") {
    const loader = new ColladaLoader(manager);
    const collada = loader.parse(await file.text(), "");
    if (!collada) throw new Error("Não foi possível ler o arquivo DAE.");
    const clips = (collada.scene as THREE.Scene & { animations?: THREE.AnimationClip[] }).animations ?? [];
    return { scene: collada.scene, clips };
  }

  if (extension === "obj") {
    const loader = new OBJLoader(manager);
    const objBase = baseName(file.name).replace(/\.obj$/i, "");
    const mtl =
      files.find((item) => extensionOf(item.name) === "mtl" && baseName(item.name).replace(/\.mtl$/i, "") === objBase) ??
      files.find((item) => extensionOf(item.name) === "mtl");
    if (mtl) {
      const mtlLoader = new MTLLoader(manager);
      const materials = mtlLoader.parse(await mtl.text(), "");
      materials.preload();
      loader.setMaterials(materials);
    }
    return { scene: loader.parse(await file.text()), clips: [] };
  }

  if (extension === "stl") {
    const loader = new STLLoader(manager);
    const geometry = loader.parse(await file.arrayBuffer());
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: 0xc7ced8, roughness: 0.66, metalness: 0.08 }),
    );
    mesh.name = file.name.replace(/\.[^.]+$/, "");
    const scene = new THREE.Group();
    scene.name = mesh.name;
    scene.add(mesh);
    return { scene, clips: [] };
  }

  throw new Error(`Formato .${extension} não suportado. Use FBX, OBJ, DAE, glTF, GLB ou STL.`);
}

async function arrayBufferToDataUrl(buffer: ArrayBuffer): Promise<string> {
  const blob = new Blob([buffer], { type: "model/gltf-binary" });
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Falha ao preparar o modelo."));
    reader.readAsDataURL(blob);
  });
}

export async function prepareModelFiles(files: File[], options: ModelImportOptions = {}): Promise<PreparedModel> {
  const entry = files.find((file) => (MODEL_EXTENSIONS as readonly string[]).includes(extensionOf(file.name)));
  if (!entry) {
    throw new Error("Selecione um arquivo de modelo FBX, OBJ, DAE, glTF, GLB ou STL.");
  }

  const resources = makeResourceMap(files);
  const resourceManager = createManager(resources.map);
  try {
    const parsed = await parseEntry(entry, files, resourceManager.manager);
    resourceManager.flush();
    await waitForResources(resourceManager.idle);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 150));
    normalizeScene(parsed.scene);
    const format = extensionOf(entry.name);
    const fbxUnitScaleFactor = parsed.scene.userData.unitScaleFactor;
    const box = new THREE.Box3().setFromObject(parsed.scene, true);
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const scale = modelAutoScale([size.x, size.y, size.z], {
      format,
      fbxUnitScaleFactor: typeof fbxUnitScaleFactor === "number" ? fbxUnitScaleFactor : undefined,
      units: options.units,
    });
    if (scale !== 1) {
      parsed.scene.scale.multiplyScalar(scale);
    }

    const anchor = options.anchor ?? "base";
    parsed.scene.updateMatrixWorld(true);
    box.setFromObject(parsed.scene, true);
    if (!box.isEmpty() && anchor !== "keep") {
      const center = box.getCenter(new THREE.Vector3());
      parsed.scene.position.x -= center.x;
      parsed.scene.position.z -= center.z;
      parsed.scene.position.y -= anchor === "base" ? box.min.y : center.y;
      parsed.scene.updateMatrixWorld(true);
      box.setFromObject(parsed.scene, true);
    }
    const finalSize = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const finalCenter = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    const stats = collectStats(parsed.scene, parsed.clips);

    const exporter = new GLTFExporter();
    const exported = await exporter.parseAsync(parsed.scene, {
      binary: true,
      animations: parsed.clips,
      onlyVisible: false,
    });
    if (!(exported instanceof ArrayBuffer)) throw new Error("Não foi possível converter o modelo para GLB.");

    return {
      fileName: entry.name,
      format: format.toLocaleUpperCase(),
      dataUrl: await arrayBufferToDataUrl(exported),
      sourceBytes: entry.size,
      stats,
      dimensions: [finalSize.x, finalSize.y, finalSize.z],
      bounds: {
        min: box.isEmpty() ? [0, 0, 0] : [box.min.x, box.min.y, box.min.z],
        max: box.isEmpty() ? [0, 0, 0] : [box.max.x, box.max.y, box.max.z],
      },
      center: [finalCenter.x, finalCenter.y, finalCenter.z],
      unitScale: scale,
      unitLabel: options.units && options.units !== "auto"
        ? MODEL_UNIT_LABELS[options.units]
        : format === "fbx" && typeof fbxUnitScaleFactor === "number"
          ? `FBX ${fbxUnitScaleFactor} × 0,01 m`
          : "Metros (1 unidade = 1 m)",
      animations: parsed.clips.map((clip) => clip.name || "Animação"),
      rootName: parsed.scene.name || entry.name.replace(/\.[^.]+$/, ""),
      scene: parsed.scene,
      clips: parsed.clips,
      dispose: resources.revoke,
    };
  } catch (error) {
    resources.revoke();
    throw error;
  }
}
