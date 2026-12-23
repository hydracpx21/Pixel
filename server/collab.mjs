import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const COLORS = ["#ff8a3d", "#4cc9f0", "#b388ff", "#ffd166", "#7bd88f", "#ff6b9a"];
const MAX_MEMBERS = 5;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const EDIT_ROLES = new Set(["owner", "admin", "editor"]);
const ADMIN_ROLES = new Set(["owner", "admin"]);

const makeCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");

const publicMember = (member) => ({
  id: member.id,
  name: member.name,
  color: member.color,
  role: member.role,
  online: Boolean(member.sockets?.size),
  selection: member.selection ?? null,
  joinedAt: member.joinedAt,
});

const publicSession = (session) => ({
  id: session.id,
  code: session.code,
  projectId: session.projectId,
  projectName: session.projectName,
  ownerId: session.ownerId,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
  revision: session.revision,
  members: [...session.members.values()].map(publicMember),
});

const colorFor = (index) => COLORS[index % COLORS.length];

export class CollabHub {
  constructor(dataDir) {
    this.file = path.join(dataDir, "collab.json");
    this.sessions = new Map();
    this.persistTimer = null;
    this.ready = this.load();
  }

  async load() {
    try {
      const raw = await readFile(this.file, "utf8");
      const data = JSON.parse(raw);
      for (const session of data.sessions ?? []) {
        session.members = new Map((session.members ?? []).map((member) => [member.id, { ...member, sockets: new Set() }]));
        this.sessions.set(session.id, session);
      }
    } catch {
      /* first run */
    }
  }

  queuePersist() {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => void this.persist(), 1000);
  }

  async persist() {
    try {
      await mkdir(path.dirname(this.file), { recursive: true });
      const sessions = [...this.sessions.values()].map((session) => ({
        ...session,
        members: [...session.members.values()].map(({ sockets, ...member }) => member),
      }));
      await writeFile(this.file, JSON.stringify({ sessions }));
    } catch (error) {
      console.error("[collab] persist failed", error.message);
    }
  }

  auth(sessionId, token) {
    const session = this.sessions.get(sessionId);
    if (!session) return { error: "Sessão não encontrada", status: 404 };
    const member = [...session.members.values()].find((item) => item.token === token);
    if (!member) return { error: "Token inválido", status: 401 };
    return { session, member };
  }

  create({ projectId, projectName, project, user }) {
    if (!user?.id || !user?.name) return { status: 400, error: "Usuário inválido" };
    const id = randomUUID();
    let code = makeCode();
    while ([...this.sessions.values()].some((session) => session.code === code)) code = makeCode();
    const now = Date.now();
    const owner = {
      id: user.id,
      name: String(user.name).slice(0, 40),
      color: user.color || colorFor(0),
      role: "owner",
      token: randomUUID(),
      joinedAt: now,
      selection: null,
      sockets: new Set(),
    };
    const session = {
      id,
      code,
      projectId: String(projectId ?? id),
      projectName: String(projectName ?? "Projeto"),
      ownerId: owner.id,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      project: project ?? null,
      members: new Map([[owner.id, owner]]),
    };
    this.sessions.set(id, session);
    this.queuePersist();
    return { status: 200, body: { token: owner.token, session: publicSession(session), project, revision: session.revision } };
  }

  join({ code, user }) {
    if (!user?.id || !user?.name) return { status: 400, error: "Usuário inválido" };
    const session = [...this.sessions.values()].find((item) => item.code === String(code ?? "").toUpperCase().trim());
    if (!session) return { status: 404, error: "Código de convite inválido" };
    const existing = session.members.get(user.id);
    if (existing) {
      existing.name = String(user.name).slice(0, 40);
      this.broadcastMembers(session);
      this.queuePersist();
      return { status: 200, body: { token: existing.token, session: publicSession(session), project: session.project, revision: session.revision } };
    }
    if (session.members.size >= MAX_MEMBERS) return { status: 409, error: "Sessão cheia (limite de 5 participantes)" };
    const now = Date.now();
    const member = {
      id: user.id,
      name: String(user.name).slice(0, 40),
      color: user.color || colorFor(session.members.size),
      role: "editor",
      token: randomUUID(),
      joinedAt: now,
      selection: null,
      sockets: new Set(),
    };
    session.members.set(member.id, member);
    this.broadcastMembers(session);
    this.queuePersist();
    return { status: 200, body: { token: member.token, session: publicSession(session), project: session.project, revision: session.revision } };
  }

  action({ sessionId, token, action, targetId, value }) {
    const auth = this.auth(sessionId, token);
    if (auth.error) return { status: auth.status, error: auth.error };
    const { session, member } = auth;
    if (action === "leave") {
      if (member.role !== "owner") {
        session.members.delete(member.id);
        this.broadcastMembers(session);
        this.queuePersist();
      }
      return { status: 200, body: { ok: true } };
    }
    if (action === "close") {
      if (member.role !== "owner") return { status: 403, error: "Apenas o proprietário pode encerrar a sessão" };
      for (const item of session.members.values()) {
        for (const socket of item.sockets ?? []) {
          try {
            socket.send(JSON.stringify({ type: "closed" }));
            socket.close(4001, "Sessão encerrada");
          } catch {
            /* ignore */
          }
        }
      }
      this.sessions.delete(session.id);
      this.queuePersist();
      return { status: 200, body: { ok: true } };
    }
    if (action === "kick") {
      if (!ADMIN_ROLES.has(member.role)) return { status: 403, error: "Sem permissão para remover" };
      const target = session.members.get(targetId);
      if (!target) return { status: 404, error: "Participante não encontrado" };
      if (target.role === "owner") return { status: 403, error: "Não é possível remover o proprietário" };
      if (member.role === "admin" && !["editor", "viewer"].includes(target.role)) return { status: 403, error: "Administradores não removem administradores" };
      session.members.delete(target.id);
      for (const socket of target.sockets ?? []) {
        try {
          socket.send(JSON.stringify({ type: "kicked" }));
          socket.close(4003, "Removido da sessão");
        } catch {
          /* ignore */
        }
      }
      this.broadcastMembers(session);
      this.queuePersist();
      return { status: 200, body: { ok: true } };
    }
    if (action === "role") {
      if (member.role !== "owner") return { status: 403, error: "Apenas o proprietário altera permissões" };
      const target = session.members.get(targetId);
      if (!target || target.role === "owner") return { status: 403, error: "Alvo inválido" };
      if (!["admin", "editor", "viewer"].includes(value)) return { status: 400, error: "Permissão inválida" };
      target.role = value;
      this.broadcastMembers(session);
      this.queuePersist();
      return { status: 200, body: { ok: true } };
    }
    if (action === "transfer") {
      if (member.role !== "owner") return { status: 403, error: "Apenas o proprietário transfere a sessão" };
      const target = session.members.get(targetId);
      if (!target) return { status: 404, error: "Participante não encontrado" };
      member.role = "admin";
      target.role = "owner";
      session.ownerId = target.id;
      this.broadcastMembers(session);
      this.queuePersist();
      return { status: 200, body: { ok: true } };
    }
    return { status: 400, error: "Ação desconhecida" };
  }

  attachSocket(socket, sessionId, token) {
    const auth = this.auth(sessionId, token);
    if (auth.error) {
      socket.send(JSON.stringify({ type: "error", message: auth.error }));
      socket.close(4001, auth.error);
      return;
    }
    const { session, member } = auth;
    member.sockets ??= new Set();
    member.sockets.add(socket);
    socket.sessionId = session.id;
    socket.memberId = member.id;

    socket.send(JSON.stringify({
      type: "init",
      session: publicSession(session),
      project: session.project,
      revision: session.revision,
      me: { id: member.id, role: member.role, name: member.name, color: member.color },
    }));
    this.broadcastMembers(session);

    socket.on("message", (raw) => {
      let message;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!message || typeof message.type !== "string") return;
      if (message.type === "ping") {
        socket.send(JSON.stringify({ type: "pong", at: Date.now() }));
        return;
      }
      if (message.type === "snapshot") {
        if (!EDIT_ROLES.has(member.role)) {
          socket.send(JSON.stringify({ type: "error", message: "Você não tem permissão de edição nesta sessão" }));
          return;
        }
        session.project = message.project;
        session.updatedAt = Date.now();
        session.revision = (session.revision ?? 0) + 1;
        this.broadcast(session, { type: "snapshot", project: session.project, revision: session.revision, by: member.id, byName: member.name }, socket);
        this.queuePersist();
        return;
      }
      if (message.type === "presence") {
        member.selection = message.selection ?? null;
        this.broadcastMembers(session);
        return;
      }
      if (message.type === "chat") {
        const text = String(message.text ?? "").slice(0, 500);
        if (!text) return;
        this.broadcast(session, { type: "chat", from: member.id, name: member.name, color: member.color, text, at: Date.now() });
      }
    });

    socket.on("close", () => {
      member.sockets?.delete(socket);
      this.broadcastMembers(session);
    });
  }

  broadcast(session, payload, except) {
    const raw = JSON.stringify(payload);
    for (const member of session.members.values()) {
      for (const socket of member.sockets ?? []) {
        if (socket === except) continue;
        if (socket.readyState === 1) socket.send(raw);
      }
    }
  }

  broadcastMembers(session) {
    this.broadcast(session, { type: "members", members: publicSession(session).members, revision: session.revision });
  }

  async handleHttp(req, res, url) {
    const route = url.pathname;
    if (!route.startsWith("/api/collab/")) return false;
    let body = {};
    if (req.method === "POST") {
      try {
        body = await readJson(req);
      } catch (error) {
        sendJson(res, 413, { error: error.message });
        return true;
      }
    }
    let result;
    if (route === "/api/collab/sessions" && req.method === "POST") result = this.create(body);
    else if (route === "/api/collab/join" && req.method === "POST") result = this.join(body);
    else if (route === "/api/collab/action" && req.method === "POST") result = this.action(body);
    else if (route === "/api/collab/health") result = { status: 200, body: { ok: true, sessions: this.sessions.size } };
    else result = { status: 404, error: "Rota não encontrada" };
    sendJson(res, result.status ?? 200, result.error ? { error: result.error } : result.body);
    return true;
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 80 * 1024 * 1024) throw new Error("Payload muito grande");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

export function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(payload));
}
