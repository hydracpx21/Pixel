import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { CollabHub, sendJson } from "./collab.mjs";
import { McpHub } from "./mcp.mjs";
import { ExportHub } from "./export.mjs";
import { UpdateHub } from "./updates.mjs";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const dataDir = path.join(root, "server", "data");
const port = Number(process.env.PORT || 12001);

const collab = new CollabHub(dataDir);
const mcp = new McpHub(dataDir, root);
const exporter = new ExportHub(dataDir, root);
const updates = new UpdateHub(dataDir, root);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
};

async function distRoot() {
  for (const candidate of [path.join(root, "dist", "pc"), path.join(root, "dist")]) {
    const info = await stat(path.join(candidate, "index.html")).catch(() => null);
    if (info) return candidate;
  }
  return null;
}

async function serveStatic(req, res, url) {
  const base = await distRoot();
  if (!base) {
    sendJson(res, 503, { error: "Build não encontrado. Rode `npm run build:pc` ou use o Vite em modo dev." });
    return;
  }
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const target = path.resolve(base, relative || "index.html");
  if (!target.startsWith(path.resolve(base))) {
    sendJson(res, 403, { error: "Acesso negado" });
    return;
  }
  let info = await stat(target).catch(() => null);
  let file = target;
  if (!info || info.isDirectory()) {
    file = path.join(base, "index.html");
    info = await stat(file).catch(() => null);
  }
  if (!info) {
    sendJson(res, 404, { error: "Não encontrado" });
    return;
  }
  const data = await readFile(file);
  res.writeHead(200, {
    "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
    "content-length": data.length,
    "cache-control": file.endsWith("index.html") ? "no-cache" : "public, max-age=3600",
  });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  try {
    if (await collab.handleHttp(req, res, url)) return;
    if (await mcp.handleHttp(req, res, url)) return;
    if (await exporter.handleHttp(req, res, url)) return;
    if (await updates.handleHttp(req, res, url)) return;
    if (url.pathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        name: "Pixel Engine Server",
        version: "2.0.0",
        uptime: Math.round(process.uptime()),
        collabSessions: collab.sessions.size,
        mcpServers: mcp.configs.length,
        exporting: exporter.running,
      });
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: "Rota não encontrada" });
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    console.error("[server]", error);
    if (!res.headersSent) sendJson(res, 500, { error: error.message });
    else res.end();
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 120 * 1024 * 1024 });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname !== "/ws/collab") {
    socket.destroy();
    return;
  }
  const sessionId = url.searchParams.get("session") ?? "";
  const token = url.searchParams.get("token") ?? "";
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.on("error", (error) => console.error("[collab] socket error", error.message));
    collab.attachSocket(ws, sessionId, token);
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`[pixel] servidor em http://0.0.0.0:${port}`);
  console.log(`[pixel] dados em ${dataDir}`);
});

const shutdown = () => {
  console.log("\n[pixel] encerrando…");
  wss.clients.forEach((socket) => socket.close(1001, "Servidor encerrado"));
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
