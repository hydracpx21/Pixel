import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "pixel-mock", version: "1.0.0" });

server.registerTool(
  "echo",
  { description: "Repete o texto recebido", inputSchema: { text: z.string().describe("Texto a repetir") } },
  async ({ text }) => ({ content: [{ type: "text", text }] }),
);

server.registerTool(
  "sum",
  { description: "Soma dois números", inputSchema: { a: z.number(), b: z.number() } },
  async ({ a, b }) => ({ content: [{ type: "text", text: String(a + b) }] }),
);

server.registerTool(
  "engine_status",
  { description: "Retorna o status simulado da engine", inputSchema: {} },
  async () => ({ content: [{ type: "text", text: "Pixel Engine online" }] }),
);

await server.connect(new StdioServerTransport());
console.error("[mcp-mock] pronto");
