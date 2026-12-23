import type { ProjectData } from "./pro/types";

export type CollabRole = "owner" | "admin" | "editor" | "viewer";
export type CollabStatus = "offline" | "connecting" | "online" | "error";

export interface CollabMember {
  id: string;
  name: string;
  color: string;
  role: CollabRole;
  online: boolean;
  selection?: { kind: string; name: string } | null;
}

export interface CollabSession {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  members: CollabMember[];
}

export interface CollabChatMessage {
  id: string;
  from: string;
  name: string;
  color: string;
  text: string;
  at: number;
}

export interface CollabProfile {
  id: string;
  name: string;
  color: string;
}

export interface CollabCredential {
  sessionId: string;
  token: string;
  code: string;
  projectId: string;
}

const PROFILE_KEY = "pixel_collab_profile_v1";
const CREDENTIALS_KEY = "pixel_collab_credentials_v1";
const COLORS = ["#ff8a3d", "#4cc9f0", "#b388ff", "#ffd166", "#7bd88f", "#ff6b9a"];

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

export function getCollabProfile(): CollabProfile {
  const stored = readJson<CollabProfile | null>(PROFILE_KEY, null);
  if (stored?.id && stored.name) return stored;
  const profile: CollabProfile = {
    id: localStorage.getItem("pixel_user_id") ?? crypto.randomUUID(),
    name: `Jogador ${Math.floor(Math.random() * 900 + 100)}`,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  writeJson(PROFILE_KEY, profile);
  try {
    localStorage.setItem("pixel_user_id", profile.id);
  } catch {
    /* ignore */
  }
  return profile;
}

export function saveCollabProfile(name: string, color?: string): CollabProfile {
  const current = getCollabProfile();
  const profile: CollabProfile = { ...current, name: name.trim().slice(0, 40) || current.name, color: color ?? current.color };
  writeJson(PROFILE_KEY, profile);
  return profile;
}

export const loadCredentials = (): Record<string, CollabCredential> => readJson(CREDENTIALS_KEY, {});
export const getCredential = (projectId: string): CollabCredential | null => loadCredentials()[projectId] ?? null;

export const saveCredential = (credential: CollabCredential): void => {
  const all = loadCredentials();
  all[credential.projectId] = credential;
  writeJson(CREDENTIALS_KEY, all);
};

export const clearCredential = (projectId: string): void => {
  const all = loadCredentials();
  delete all[projectId];
  writeJson(CREDENTIALS_KEY, all);
};

const api = async <T,>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Falha na requisição (${response.status})`);
  return payload;
};

export interface CollabSessionPayload {
  token: string;
  session: CollabSession;
  project: ProjectData | null;
  revision: number;
  me?: { id: string; role: CollabRole; name: string; color: string };
}

export const createCollabSession = (project: ProjectData, projectId: string, user: CollabProfile) =>
  api<CollabSessionPayload>("/api/collab/sessions", {
    project,
    projectId,
    projectName: project.name,
    user: { id: user.id, name: user.name, color: user.color },
  });

export const joinCollabSession = (code: string, user: CollabProfile) =>
  api<CollabSessionPayload>("/api/collab/join", {
    code,
    user: { id: user.id, name: user.name, color: user.color },
  });

export const collabAction = (credential: CollabCredential, action: string, targetId?: string, value?: string) =>
  api<{ ok: boolean }>("/api/collab/action", {
    sessionId: credential.sessionId,
    token: credential.token,
    action,
    targetId,
    value,
  });

type Handlers = {
  onStatus?: (status: CollabStatus) => void;
  onInit?: (payload: CollabSessionPayload) => void;
  onSnapshot?: (project: ProjectData, revision: number, byName: string) => void;
  onMembers?: (members: CollabMember[], revision: number) => void;
  onChat?: (message: CollabChatMessage) => void;
  onError?: (message: string) => void;
  onClosed?: (reason: "kicked" | "closed") => void;
};

export class CollabConnection {
  private socket: WebSocket | null = null;
  private handlers: Handlers;
  private credential: CollabCredential;
  private closedByUser = false;
  private retry = 0;
  private retryTimer: number | undefined;
  private snapshotTimer: number | undefined;
  private pendingSnapshot: ProjectData | null = null;
  private heartbeat: number | undefined;

  constructor(credential: CollabCredential, handlers: Handlers) {
    this.credential = credential;
    this.handlers = handlers;
    this.open();
  }

  private url(): string {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const query = new URLSearchParams({ session: this.credential.sessionId, token: this.credential.token });
    return `${protocol}//${window.location.host}/ws/collab?${query.toString()}`;
  }

  private open(): void {
    this.handlers.onStatus?.("connecting");
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url());
    } catch {
      this.handlers.onStatus?.("error");
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.retry = 0;
      this.handlers.onStatus?.("online");
      this.heartbeat = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "ping" }));
      }, 20_000);
      if (this.pendingSnapshot) this.flushSnapshot();
    };
    socket.onmessage = (event) => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      switch (message.type) {
        case "init":
          this.handlers.onInit?.(message as unknown as CollabSessionPayload);
          break;
        case "snapshot":
          this.handlers.onSnapshot?.(message.project as ProjectData, Number(message.revision), String(message.byName ?? "Alguém"));
          break;
        case "members":
          this.handlers.onMembers?.(message.members as CollabMember[], Number(message.revision));
          break;
        case "chat":
          this.handlers.onChat?.(message as unknown as CollabChatMessage);
          break;
        case "error":
          this.handlers.onError?.(String(message.message ?? "Erro na sessão"));
          break;
        case "kicked":
          this.closedByUser = true;
          this.handlers.onClosed?.("kicked");
          this.socket?.close();
          break;
        case "closed":
          this.closedByUser = true;
          this.handlers.onClosed?.("closed");
          this.socket?.close();
          break;
        default:
          break;
      }
    };
    socket.onclose = () => {
      window.clearInterval(this.heartbeat);
      if (this.closedByUser) {
        this.handlers.onStatus?.("offline");
        return;
      }
      this.handlers.onStatus?.("connecting");
      this.retry = Math.min(this.retry + 1, 6);
      this.retryTimer = window.setTimeout(() => this.open(), 1000 * this.retry);
    };
    socket.onerror = () => {
      this.handlers.onStatus?.("error");
    };
  }

  queueSnapshot(project: ProjectData): void {
    this.pendingSnapshot = project;
    if (this.snapshotTimer) window.clearTimeout(this.snapshotTimer);
    this.snapshotTimer = window.setTimeout(() => this.flushSnapshot(), 320);
  }

  private flushSnapshot(): void {
    if (!this.pendingSnapshot) return;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "snapshot", project: this.pendingSnapshot }));
      this.pendingSnapshot = null;
    }
  }

  sendPresence(selection: { kind: string; name: string } | null): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "presence", selection }));
    }
  }

  sendChat(text: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "chat", text }));
  }

  async leave(): Promise<void> {
    this.closedByUser = true;
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.heartbeat);
    window.clearTimeout(this.snapshotTimer);
    try {
      await collabAction(this.credential, "leave");
    } catch {
      /* session may be gone */
    }
    this.socket?.close(1000, "Saiu da sessão");
    this.handlers.onStatus?.("offline");
  }

  close(): void {
    this.closedByUser = true;
    window.clearTimeout(this.retryTimer);
    window.clearInterval(this.heartbeat);
    window.clearTimeout(this.snapshotTimer);
    this.socket?.close();
  }
}
