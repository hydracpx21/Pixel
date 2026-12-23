import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { ZipArchive } from "archiver";
import { sendJson } from "./collab.mjs";

const PLATFORMS = [
  { id: "web", name: "Web (desktop)", touch: false },
  { id: "mobile", name: "Web responsivo (celular)", touch: true },
  { id: "pwa", name: "PWA instalável (offline)", touch: false },
];

const PWA_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb066"/><stop offset="1" stop-color="#ff7a1a"/></linearGradient></defs><rect width="512" height="512" rx="96" fill="#0a0d12"/><rect x="64" y="64" width="384" height="384" rx="72" fill="url(#g)"/><text x="256" y="318" font-family="Inter, Arial, sans-serif" font-size="170" font-weight="800" fill="#0a0d12" text-anchor="middle">PE</text></svg>`;

const PWA_SW = `const CACHE = "pixel-engine-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    try {
      const response = await fetch(event.request);
      if (response.ok && new URL(event.request.url).origin === location.origin) cache.put(event.request, response.clone());
      return response;
    } catch {
      return (await cache.match("./index.html")) || Response.error();
    }
  })());
});
`;

const SERVIR = `import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = process.cwd();
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json" };
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://local");
  const file = path.join(root, url.pathname === "/" ? "index.html" : url.pathname);
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404); res.end("404");
  }
}).listen(Number(process.env.PORT) || 8080, () => console.log("Jogo em http://localhost:" + (Number(process.env.PORT) || 8080)));
`;

export class ExportHub {
  constructor(dataDir, root) {
    this.dataDir = dataDir;
    this.root = root;
    this.exportsDir = path.join(dataDir, "exports");
    this.jobs = new Map();
    this.running = false;
  }

  async handleHttp(req, res, url) {
    const route = url.pathname;
    if (!route.startsWith("/api/export/")) return false;
    try {
      if (route === "/api/export/platforms" && req.method === "GET") {
        sendJson(res, 200, { platforms: PLATFORMS });
        return true;
      }
      if (route === "/api/export/jobs" && req.method === "POST") {
        if (this.running) {
          sendJson(res, 409, { error: "Já existe uma exportação em andamento" });
          return true;
        }
        const body = await readJson(req);
        if (!body.project) {
          sendJson(res, 400, { error: "Projeto ausente" });
          return true;
        }
        const id = randomUUID();
        const platform = PLATFORMS.find((item) => item.id === body.platform) ?? PLATFORMS[0];
        const job = {
          id,
          status: "queued",
          progress: 0,
          stage: "Na fila",
          logs: [],
          error: null,
          platform: platform.id,
          createdAt: Date.now(),
          downloadUrl: null,
        };
        this.jobs.set(id, job);
        void this.run(job, body.project, platform, body.options ?? {});
        sendJson(res, 202, { job });
        return true;
      }
      const jobMatch = route.match(/^\/api\/export\/jobs\/([^/]+)$/);
      if (jobMatch && req.method === "GET") {
        const job = this.jobs.get(jobMatch[1]);
        if (!job) {
          sendJson(res, 404, { error: "Exportação não encontrada" });
          return true;
        }
        sendJson(res, 200, { job });
        return true;
      }
      const downloadMatch = route.match(/^\/api\/export\/download\/([A-Za-z0-9-]+)\.zip$/);
      if (downloadMatch && req.method === "GET") {
        const file = path.join(this.exportsDir, `${downloadMatch[1]}.zip`);
        const info = await stat(file).catch(() => null);
        if (!info) {
          sendJson(res, 404, { error: "Arquivo não encontrado" });
          return true;
        }
        res.writeHead(200, {
          "content-type": "application/zip",
          "content-length": info.size,
          "content-disposition": `attachment; filename="pixel-engine-${downloadMatch[1].slice(0, 8)}.zip"`,
          "cache-control": "no-store",
        });
        const { createReadStream } = await import("node:fs");
        createReadStream(file).pipe(res);
        return true;
      }
      sendJson(res, 404, { error: "Rota de exportação não encontrada" });
      return true;
    } catch (error) {
      sendJson(res, 500, { error: error.message });
      return true;
    }
  }

  log(job, message) {
    job.logs.push(`${new Date().toLocaleTimeString("pt-BR")} · ${message}`);
    if (job.logs.length > 200) job.logs.shift();
  }

  async run(job, project, platform, options) {
    this.running = true;
    try {
      job.status = "running";
      job.stage = "Preparando arquivos";
      job.progress = 6;
      this.log(job, `Exportação iniciada para ${platform.name}`);
      await mkdir(this.exportsDir, { recursive: true });

      const projectFile = path.join(this.exportsDir, `${job.id}.project.json`);
      await writeFile(projectFile, JSON.stringify(project));
      const config = {
        title: options.title || project.name || "Pixel Engine",
        platform: platform.id,
        touch: platform.touch || Boolean(options.touch),
        width: options.width ?? 1280,
        height: options.height ?? 720,
        fullscreen: options.fullscreen !== false,
      };
      this.log(job, "Projeto e configuração gravados");

      job.stage = "Compilando player";
      job.progress = 20;
      await this.build(job);

      job.stage = "Verificando arquivos gerados";
      job.progress = 72;
      const playerDir = path.join(this.root, "dist", "player");
      const index = await stat(path.join(playerDir, "index.html")).catch(() => null);
      if (!index) {
        await copyFile(path.join(playerDir, "player.html"), path.join(playerDir, "index.html")).catch(() => undefined);
      }
      const entry = await stat(path.join(playerDir, "index.html")).catch(() => null);
      if (!entry) throw new Error("Build do player não gerou dist/player/index.html");
      this.log(job, "Build do player validado");

      if (platform.id === "pwa") {
        const indexPath = path.join(playerDir, "index.html");
        let html = await readFile(indexPath, "utf8");
        if (!html.includes("manifest.webmanifest")) {
          html = html.replace("</head>", [
            '    <link rel="manifest" href="./manifest.webmanifest" />',
            '    <meta name="theme-color" content="#0a0d12" />',
            "    <script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');</script>",
            "  </head>",
          ].join("\n"));
          await writeFile(indexPath, html);
        }
        await writeFile(path.join(playerDir, "manifest.webmanifest"), JSON.stringify({
          name: config.title,
          short_name: config.title.slice(0, 14),
          start_url: "./index.html",
          scope: "./",
          display: "standalone",
          background_color: "#0a0d12",
          theme_color: "#0a0d12",
          orientation: "any",
          icons: [{ src: "./icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
        }, null, 2));
        await writeFile(path.join(playerDir, "icon.svg"), PWA_ICON);
        await writeFile(path.join(playerDir, "sw.js"), PWA_SW);
        this.log(job, "Manifest e service worker PWA gerados");
      }

      job.stage = "Compactando pacote";
      job.progress = 82;
      const zipPath = path.join(this.exportsDir, `${job.id}.zip`);
      await this.zip(zipPath, playerDir, {
        "project.json": await readFile(projectFile, "utf8"),
        "player-config.json": JSON.stringify(config, null, 2),
        "servir.mjs": SERVIR,
        "LEIA-ME.txt": [
          `Jogo: ${config.title}`,
          `Plataforma: ${platform.name}`,
          "",
          "Como executar:",
          "1. Extraia o zip em uma pasta.",
          "2. Abra o terminal na pasta e rode: node servir.mjs",
          "3. Abra http://localhost:8080 no navegador.",
          "",
          "Os arquivos são estáticos. Também funciona com qualquer servidor HTTP.",
        ].join("\n"),
      });
      const info = await stat(zipPath);
      job.progress = 100;
      job.status = "done";
      job.stage = "Concluído";
      job.downloadUrl = `/api/export/download/${job.id}.zip`;
      job.size = info.size;
      this.log(job, `Pacote gerado (${Math.round(info.size / 1024)} KB)`);
    } catch (error) {
      job.status = "error";
      job.progress = 100;
      job.stage = "Falhou";
      job.error = error.message;
      this.log(job, `ERRO: ${error.message}`);
    } finally {
      this.running = false;
      job.finishedAt = Date.now();
    }
  }

  build(job) {
    return new Promise((resolve, reject) => {
      const child = spawn("npm", ["run", "build:player"], { cwd: this.root, env: { ...process.env, NODE_ENV: "production" } });
      let sawError = "";
      const handle = (chunk) => {
        const text = String(chunk);
        for (const line of text.split(/\r?\n/)) {
          const clean = line.trim();
          if (!clean) continue;
          if (/error|failed|erro/i.test(clean)) sawError = clean;
          this.log(job, clean.slice(0, 240));
        }
        job.progress = Math.min(68, job.progress + 3);
      };
      child.stdout.on("data", handle);
      child.stderr.on("data", handle);
      child.on("error", (error) => reject(new Error(`Falha ao iniciar build: ${error.message}`)));
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(sawError || `Compilação falhou (código ${code})`));
      });
    });
  }

  zip(target, playerDir, extras) {
    return new Promise((resolve, reject) => {
      const output = createWriteStream(target);
      const archive = new ZipArchive({ zlib: { level: 9 } });
      output.on("close", resolve);
      output.on("error", reject);
      archive.on("error", reject);
      archive.pipe(output);
      archive.directory(playerDir, false);
      for (const [name, content] of Object.entries(extras)) archive.append(content, { name });
      void archive.finalize();
    });
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 120 * 1024 * 1024) throw new Error("Payload muito grande");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
