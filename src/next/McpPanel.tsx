import { useCallback, useEffect, useState } from "react";
import { IconPlus, IconRefresh, IconServer, IconTerminal, IconTrash } from "../components/icons";
import "./mcp.css";

interface McpTool {
  name: string;
  description?: string;
  inputSchema?: { type?: string; properties?: Record<string, { type?: string; description?: string }>; required?: string[] };
}

interface McpServer {
  id: string;
  name: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  url: string;
  enabled: boolean;
  connected: boolean;
  tools: McpTool[];
  allowedTools: string[];
  error?: string;
}

const api = async <T,>(path: string, body?: unknown, method?: string): Promise<T> => {
  const response = await fetch(path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? `Falha (${response.status})`);
  return payload;
};

export function McpPanel({ projectId }: { projectId: string }) {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<"stdio" | "http">("stdio");
  const [command, setCommand] = useState("node");
  const [args, setArgs] = useState("server/mcp-mock.mjs");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const payload = await api<{ servers: McpServer[] }>("/api/mcp/servers");
      setServers(payload.servers);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    setError(null);
    setOutput(null);
    try {
      await api("/api/mcp/servers", {
        name: name.trim() || command || url,
        transport,
        command: transport === "stdio" ? command.trim() : "",
        args: transport === "stdio" ? args.split(/\s+/).filter(Boolean) : [],
        url: transport === "http" ? url.trim() : "",
        projectIds: ["*"],
        allowedTools: ["*"],
        enabled: true,
      });
      await load();
      setName("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (server: McpServer, action: "reconnect" | "toggle" | "delete") => {
    setBusy(true);
    setError(null);
    try {
      if (action === "delete") await api(`/api/mcp/servers/${server.id}`, undefined, "DELETE");
      else if (action === "toggle") await api(`/api/mcp/servers/${server.id}/permissions`, { enabled: !server.enabled, projectIds: ["*"], allowedTools: ["*"] });
      else await api(`/api/mcp/servers/${server.id}/reconnect`, {});
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const callTool = async (server: McpServer, tool: McpTool) => {
    setBusy(true);
    setError(null);
    setOutput("Executando…");
    try {
      const properties = tool.inputSchema?.properties ?? {};
      const sample: Record<string, unknown> = {};
      for (const [key, schema] of Object.entries(properties)) {
        sample[key] = schema.type === "number" ? 1 : schema.type === "boolean" ? true : "teste";
      }
      const payload = await api<{ result: { content?: Array<{ type: string; text?: string }> } }>(
        `/api/mcp/servers/${server.id}/call`,
        { tool: tool.name, arguments: sample, projectId },
      );
      const text = payload.result.content?.map((entry) => entry.text ?? `[${entry.type}]`).join("\n") ?? "Sem conteúdo";
      setOutput(`${tool.name} → ${text}`);
    } catch (cause) {
      setOutput(null);
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="re-mcp">
      <div className="re-mcp__intro">
        <IconServer size={18} />
        <p>
          Conecte servidores <strong>MCP</strong> (Model Context Protocol) para expor ferramentas externas ao editor e à IA.
          Servidores locais usam <code>stdio</code>; serviços remotos usam <code>HTTP/SSE</code>.
        </p>
      </div>

      {error ? <div className="re-mcp__error" role="alert">{error}</div> : null}
      {output ? <pre className="re-mcp__output">{output}</pre> : null}

      <div className="re-mcp__layout">
        <section className="re-mcp__list">
          <header>
            <span>Servidores</span>
            <button type="button" onClick={() => void load()} title="Atualizar"><IconRefresh size={13} /></button>
          </header>
          {servers.length === 0 ? <p className="re-mcp__empty">Nenhum servidor conectado.</p> : null}
          {servers.map((server) => (
            <article key={server.id} className={`re-mcp__server${server.connected ? " is-on" : ""}`}>
              <header>
                <div>
                  <strong>{server.name}</strong>
                  <span>{server.transport === "stdio" ? `${server.command} ${server.args.join(" ")}` : server.url}</span>
                </div>
                <i className={server.connected ? "is-on" : ""} title={server.connected ? "Conectado" : "Desconectado"} />
              </header>
              {server.error ? <p className="re-mcp__server-error">{server.error}</p> : null}
              <div className="re-mcp__actions">
                <button type="button" disabled={busy} onClick={() => void act(server, "reconnect")}>{server.connected ? "Reconectar" : "Conectar"}</button>
                <button type="button" disabled={busy} onClick={() => void act(server, "toggle")}>{server.enabled ? "Desativar" : "Ativar"}</button>
                <button type="button" className="is-danger" disabled={busy} onClick={() => void act(server, "delete")} title="Remover"><IconTrash size={12} /></button>
              </div>
              {server.tools.length > 0 ? (
                <ul className="re-mcp__tools">
                  {server.tools.map((tool) => (
                    <li key={tool.name}>
                      <div>
                        <strong>{tool.name}</strong>
                        {tool.description ? <span>{tool.description}</span> : null}
                      </div>
                      <button type="button" disabled={busy || !server.connected} onClick={() => void callTool(server, tool)} title="Executar com valores de teste">
                        <IconTerminal size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : server.connected ? <p className="re-mcp__empty">Nenhuma ferramenta publicada.</p> : null}
            </article>
          ))}
        </section>

        <section className="re-mcp__form">
          <header>Adicionar servidor</header>
          <label>
            <span>Nome</span>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Meu servidor MCP" />
          </label>
          <label>
            <span>Transporte</span>
            <select value={transport} onChange={(event) => setTransport(event.target.value as "stdio" | "http")}>
              <option value="stdio">stdio (processo local)</option>
              <option value="http">HTTP (remoto)</option>
            </select>
          </label>
          {transport === "stdio" ? (
            <>
              <label>
                <span>Comando</span>
                <input value={command} onChange={(event) => setCommand(event.target.value)} placeholder="node" />
              </label>
              <label>
                <span>Argumentos</span>
                <input value={args} onChange={(event) => setArgs(event.target.value)} placeholder="server/mcp-mock.mjs" />
              </label>
            </>
          ) : (
            <label>
              <span>URL do servidor</span>
              <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://exemplo.com/mcp" />
            </label>
          )}
          <button type="button" className="re-btn re-btn--primary" disabled={busy} onClick={() => void add()}>
            <IconPlus size={14} /> {busy ? "Conectando…" : "Conectar servidor"}
          </button>
          <p className="re-mcp__hint">
            Para testar localmente: comando <code>node</code>, argumentos <code>server/mcp-mock.mjs</code>. A IA acessa as
            ferramentas via <code>/api/mcp/ai/tools</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
