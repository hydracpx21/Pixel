import type { ProjectData } from "./types";

const DB_NAME = "pixel-engine-pro";
const STORE = "projects";
const SNAPSHOTS = "snapshots";
const SNAPSHOT_LIMIT = 12;
const LS_PREFIX = "pixel_engine_pro_project_v1";
const LS_SNAPSHOTS = "pixel_engine_pro_snapshots_v1";

export interface SnapshotMeta {
  id: string;
  projectId: string;
  savedAt: number;
  name: string;
  sceneName: string;
  nodes: number;
}

interface SnapshotRecord extends SnapshotMeta {
  project: ProjectData;
}

const snapshotMeta = (record: SnapshotRecord): SnapshotMeta => ({
  id: record.id,
  projectId: record.projectId,
  savedAt: record.savedAt,
  name: record.name,
  sceneName: record.sceneName,
  nodes: record.nodes,
});

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(SNAPSHOTS)) db.createObjectStore(SNAPSHOTS, { keyPath: "id" });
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

const readSnapshotsLocal = (): SnapshotRecord[] => {
  try {
    const raw = localStorage.getItem(LS_SNAPSHOTS);
    const parsed = raw ? (JSON.parse(raw) as SnapshotRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeSnapshotsLocal = (records: SnapshotRecord[]): void => {
  try {
    localStorage.setItem(LS_SNAPSHOTS, JSON.stringify(records));
  } catch {
    /* storage unavailable */
  }
};

export async function saveSnapshot(project: ProjectData, projectId = "current"): Promise<SnapshotMeta | null> {
  const scene = project.scenes.find((item) => item.id === project.activeSceneId) ?? project.scenes[0];
  const record: SnapshotRecord = {
    id: `${projectId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    savedAt: Date.now(),
    name: project.name,
    sceneName: scene?.name ?? "—",
    nodes: scene?.nodes.length ?? 0,
    project,
  };
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS, "readwrite");
      tx.objectStore(SNAPSHOTS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const all = await new Promise<SnapshotRecord[]>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS, "readonly");
      const request = tx.objectStore(SNAPSHOTS).getAll();
      request.onsuccess = () => resolve((request.result as SnapshotRecord[]) ?? []);
      request.onerror = () => reject(request.error);
    });
    const stale = all
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(SNAPSHOT_LIMIT);
    if (stale.length) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(SNAPSHOTS, "readwrite");
        stale.forEach((item) => tx.objectStore(SNAPSHOTS).delete(item.id));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    db.close();
    return snapshotMeta(record);
  } catch {
    const records = readSnapshotsLocal().filter((item) => item.id !== record.id);
    records.unshift(record);
    writeSnapshotsLocal(
      records
        .filter((item) => item.projectId === projectId)
        .sort((a, b) => b.savedAt - a.savedAt)
        .slice(0, SNAPSHOT_LIMIT),
    );
    return snapshotMeta(record);
  }
}

export async function listSnapshots(projectId = "current"): Promise<SnapshotMeta[]> {
  try {
    const db = await openDatabase();
    const all = await new Promise<SnapshotRecord[]>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS, "readonly");
      const request = tx.objectStore(SNAPSHOTS).getAll();
      request.onsuccess = () => resolve((request.result as SnapshotRecord[]) ?? []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return all
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => b.savedAt - a.savedAt)
      .map(snapshotMeta);
  } catch {
    return readSnapshotsLocal()
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => b.savedAt - a.savedAt)
      .map(snapshotMeta);
  }
}

export async function loadSnapshot(projectId: string, snapshotId: string): Promise<ProjectData | null> {
  try {
    const db = await openDatabase();
    const record = await new Promise<SnapshotRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOTS, "readonly");
      const request = tx.objectStore(SNAPSHOTS).get(snapshotId);
      request.onsuccess = () => resolve(request.result as SnapshotRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (record?.project && record.projectId === projectId) return record.project;
  } catch {
    /* fall through */
  }
  return readSnapshotsLocal().find((item) => item.id === snapshotId && item.projectId === projectId)?.project ?? null;
}

export async function deleteSnapshots(projectId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SNAPSHOTS, "readwrite");
      const request = tx.objectStore(SNAPSHOTS).getAll();
      request.onsuccess = () => {
        (request.result as SnapshotRecord[]).filter((item) => item.projectId === projectId).forEach((item) => tx.objectStore(SNAPSHOTS).delete(item.id));
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    /* ignore */
  }
  writeSnapshotsLocal(readSnapshotsLocal().filter((item) => item.projectId !== projectId));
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
