import type { ProjectData } from "./types";

const DB_NAME = "pixel-engine-pro";
const STORE = "projects";
const LS_PREFIX = "pixel_engine_pro_project_v1";

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export async function saveProjectData(project: ProjectData, projectId = "current"): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(project, projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(`${LS_PREFIX}:${projectId}`, JSON.stringify(project));
    } catch {
      // storage unavailable
    }
  }
}

export async function loadProjectData(projectId = "current"): Promise<ProjectData | null> {
  try {
    const db = await openDatabase();
    const value = await new Promise<ProjectData | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(projectId);
      request.onsuccess = () => resolve((request.result as ProjectData | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (value) return value;
  } catch {
    // fall through to localStorage
  }
  try {
    const raw = localStorage.getItem(`${LS_PREFIX}:${projectId}`);
    return raw ? (JSON.parse(raw) as ProjectData) : null;
  } catch {
    return null;
  }
}

export async function deleteProjectData(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // fall through to localStorage
  }
  try {
    localStorage.removeItem(`${LS_PREFIX}:${projectId}`);
  } catch {
    // storage unavailable
  }
}

export function downloadProject(project: ProjectData): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${project.name.replace(/[^\w-]+/g, "_") || "projeto"}.pixelproj.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export async function readProjectFile(file: File): Promise<ProjectData> {
  const text = await readFileAsText(file);
  const data = JSON.parse(text) as ProjectData;
  if (!data || data.version !== 1 || !Array.isArray(data.scenes) || !data.assets) {
    throw new Error("Arquivo de projeto inválido");
  }
  return data;
}
