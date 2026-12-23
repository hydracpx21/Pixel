import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { sendJson } from "./collab.mjs";

const CLIENT_INFO = { name: "pixel-engine", version: "2.0.0" };
const CONNECT_TIMEOUT = 20_000;

const withTimeout = (promise, ms, message) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);

export class McpHub {
  constructor(dataDir, workspaceRoot) {
    this.file = path.join(dataDir, "mcp.json");
    this.workspaceRoot = workspaceRoot;
    this.configs = [];
    this.clients = new Map();
    this.tools = new Map();
    this.errors = new Map();
    this.persistTimer = null;
    this.ready = this.load();
  }

  async load() {
    try {
      const data = JSON.parse(await readFile(this.file, "utf8"));
      this.configs = Array.isArray(data.servers) ? data.servers : [];
    } catch {
      this.configs = [];
    }
    for (const config of this.configs) {
      if (config.enabled !== false) void this.connect(config.id).catch(() => undefined);
    }
  }

  queuePersist() {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => void this.persist(), 300);
  }

  async persist() {
    await mkdir(path.dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify({ servers: this.configs }, null, 2));
  }

  get(id) {
    return this.configs.find((config) => config.id === id);
  }

  summary(config) {
    const client = this.clients.get(config.id);
    return {
      ...config,
      connected: Boolean(client),
      tools: this.tools.get(config.id) ?? [],
      error: this.errors.get(config.id) ?? null,
    };
  }

  async connect(id) {
    const config = this.get(id);
    if (!config) throw new Error("Servidor MCP não encontrado");
    await this.disconnect(id);
    const client = new Client(CLIENT_INFO, { capabilities: {} });
    let transport;
    if (config.transport === "stdio") {
      if (!config.command) throw new Error("Comando stdio não configurado");
      transport = new StdioClientTransport({
        command: config.command,
        args: Array.isArray(config.args) ? config.args : [],
        cwd: config.cwd || this.workspaceRoot,
        env: { ...process.env, ...(config.env ?? {}) },
        stderr: "pipe",
      });
      transport.onerror = (error) => this.errors.set(id, error.message);
    } else if (config.transport === "sse") {
      transport = new SSEClientTransport(new URL(config.url), {
        requestInit: { headers: config.headers ?? {} },
      });
    } else {
      transport = new StreamableHTTPClientTransport(new URL(config.url), {
        requestInit: { headers: config.headers ?? {} },
      });
    }
    await withTimeout(client.connect(transport), CONNECT_TIMEOUT, "Tempo esgotado ao conectar ao servidor MCP");
    const listed = await withTimeout(client.listTools(), CONNECT_TIMEOUT, "Tempo esgotado ao listar ferramentas");
    this.clients.set(id, client);
    this.tools.set(id, (listed.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description ?? "",
      inputSchema: tool.inputSchema ?? { type: "object", properties: {} },
    })));
    this.errors.delete(id);
    return this.summary(config);
  }

  async disconnect(id) {
    const client = this.clients.get(id);
    this.clients.delete(id);
    this.tools.delete(id);
    if (client) {
      try {
        await client.close();
      } catch {
        /* ignore */
      }
    }
  }

  permissionError(config, projectId, tool) {
    const projects = config.projectIds ?? ["*"];
    if (!projects.includes("*") && projectId && !projects.includes(projectId)) {
      return "Este servidor MCP não tem permissão para este projeto";
    }
    const allowed = config.allowedTools ?? ["*"];
    if (tool && !allowed.includes("*") && !allowed.includes(tool)) {
      return `Ferramenta ${tool} não permitida nas configurações`;
    }
    return null;
  }

  async handleHttp(req, res, url) {
    const route = url.pathname;
    if (!route.startsWith("/api/mcp/")) return false;
    let body = {};
    if (req.method === "POST") {
      try {
        body = await readJson(req);
      } catch (error) {
        sendJson(res, 413, { error: error.message });
        return true;
      }
    }
    try {
      if (route === "/api/mcp/servers" && req.method === "GET") {
        sendJson(res, 200, { servers: this.configs.map((config) => this.summary(config)) });
        return true;
      }
      if (route === "/api/mcp/servers" && req.method === "POST") {
        if (!body.name || !body.transport) {
          sendJson(res, 400, { error: "Nome e transporte são obrigatórios" });
          return true;
        }
        if (body.transport === "stdio" && !body.command) {
          sendJson(res, 400, { error: "Comando é obrigatório para stdio" });
          return true;
        }
        if (body.transport !== "stdio" && !body.url) {
          sendJson(res, 400, { error: "URL é obrigatória para HTTP/SSE" });
          return true;
        }
        const config = {
          id: randomUUID(),
          name: String(body.name).slice(0, 60),
          transport: body.transport,
          command: body.command ?? "",
          args: Array.isArray(body.args) ? body.args.map(String) : [],
          cwd: body.cwd ?? "",
          env: body.env && typeof body.env === "object" ? body.env : {},
          url: body.url ?? "",
          headers: body.headers && typeof body.headers === "object" ? body.headers : {},
          enabled: true,
          projectIds: Array.isArray(body.projectIds) && body.projectIds.length ? body.projectIds.map(String) : ["*"],
          allowedTools: Array.isArray(body.allowedTools) && body.allowedTools.length ? body.allowedTools.map(String) : ["*"],
          createdAt: Date.now(),
        };
        this.configs.push(config);
        this.queuePersist();
        const result = await this.connect(config.id);
        sendJson(res, 200, { server: result });
        return true;
      }
      const match = route.match(/^\/api\/mcp\/servers\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/);
      if (match) {
        const [, id, action, extra] = match;
        const config = this.get(id);
        if (!config) {
          sendJson(res, 404, { error: "Servidor MCP não encontrado" });
          return true;
        }
        if (req.method === "DELETE" && !action) {
          await this.disconnect(id);
          this.configs = this.configs.filter((item) => item.id !== id);
          this.queuePersist();
          sendJson(res, 200, { ok: true });
          return true;
        }
        if (req.method === "POST" && action === "reconnect") {
          this.errors.delete(id);
          const result = await this.connect(id);
          sendJson(res, 200, { server: result });
          return true;
        }
        if (req.method === "POST" && action === "permissions") {
          config.projectIds = Array.isArray(body.projectIds) && body.projectIds.length ? body.projectIds.map(String) : ["*"];
          config.allowedTools = Array.isArray(body.allowedTools) && body.allowedTools.length ? body.allowedTools.map(String) : ["*"];
          config.enabled = body.enabled !== false;
          this.queuePersist();
          sendJson(res, 200, { server: this.summary(config) });
          return true;
        }
        if (req.method === "POST" && action === "call") {
          const tool = body.tool;
          const denied = this.permissionError(config, body.projectId, tool);
          if (denied) {
            sendJson(res, 403, { error: denied });
            return true;
          }
          const client = this.clients.get(id);
          if (!client) {
            sendJson(res, 409, { error: "Servidor MCP desconectado" });
            return true;
          }
          const result = await withTimeout(
            client.callTool({ name: tool, arguments: body.arguments ?? {} }),
            60_000,
            "Tempo esgotado ao executar ferramenta MCP",
          );
          sendJson(res, 200, { result });
          return true;
        }
        if (req.method === "POST" && action === "tools" && extra === "refresh") {
          const result = await this.connect(id);
          sendJson(res, 200, { server: result });
          return true;
        }
      }
      if (route === "/api/mcp/ai/tools" && req.method === "GET") {
        const projectId = url.searchParams.get("projectId") ?? "";
        const tools = [];
        for (const config of this.configs) {
          if (this.permissionError(config, projectId, null)) continue;
          for (const tool of this.tools.get(config.id) ?? []) {
            if (this.permissionError(config, projectId, tool.name)) continue;
            tools.push({
              type: "function",
              function: {
                name: `mcp__${config.id}__${tool.name}`,
                description: `[${config.name}] ${tool.description}`.slice(0, 900),
                parameters: tool.inputSchema,
              },
            });
          }
        }
        sendJson(res, 200, { tools });
        return true;
      }
      if (route === "/api/mcp/ai/call" && req.method === "POST") {
        const name = String(body.name ?? "");
        const parts = name.split("__");
        if (parts.length < 3 || parts[0] !== "mcp") {
          sendJson(res, 400, { error: "Ferramenta MCP inválida" });
          return true;
        }
        const id = parts[1];
        const tool = parts.slice(2).join("__");
        const config = this.get(id);
        if (!config) {
          sendJson(res, 404, { error: "Servidor MCP não encontrado" });
          return true;
        }
        const denied = this.permissionError(config, body.projectId, tool);
        if (denied) {
          sendJson(res, 403, { error: denied });
          return true;
        }
        const client = this.clients.get(id);
        if (!client) {
          sendJson(res, 409, { error: "Servidor MCP desconectado" });
          return true;
        }
        const result = await withTimeout(
          client.callTool({ name: tool, arguments: body.arguments ?? {} }),
          60_000,
          "Tempo esgotado ao executar ferramenta MCP",
        );
        sendJson(res, 200, { result });
        return true;
      }
      sendJson(res, 404, { error: "Rota MCP não encontrada" });
      return true;
    } catch (error) {
      sendJson(res, 500, { error: error.message });
      return true;
    }
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) throw new Error("Payload muito grande");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
