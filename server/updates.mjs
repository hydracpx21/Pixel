import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { sendJson } from "./collab.mjs";

const MAX_APK_BYTES = 220 * 1024 * 1024;

const readBody = (req, limit = MAX_APK_BYTES) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size > limit) {
      reject(new Error("APK maior que o limite de 220 MB"));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});

const isLocal = (req) => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "");

export class UpdateHub {
  constructor(dataDir, root) {
    this.dataDir = dataDir;
    this.root = root;
    this.dir = path.join(dataDir, "updates");
    this.manifestPath = path.join(this.dir, "manifest.json");
  }

  async currentVersion() {
    try {
      const pkg = JSON.parse(await readFile(path.join(this.root, "package.json"), "utf8"));
      return String(pkg.version || "0.1.0");
    } catch {
      return "0.1.0";
    }
  }

  async latest() {
    try {
      return JSON.parse(await readFile(this.manifestPath, "utf8"));
    } catch {
      return null;
    }
  }

  canPublish(req) {
    if (isLocal(req)) return true;
    const expected = process.env.PIXEL_UPDATE_TOKEN;
    return Boolean(expected) && req.headers["x-pixel-token"] === expected;
  }

  async handleHttp(req, res, url) {
    if (!url.pathname.startsWith("/api/updates/")) return false;
    try {
      if (url.pathname === "/api/updates/latest" && req.method === "GET") {
        const update = await this.latest();
        if (update) {
          sendJson(res, 200, update);
        } else {
          sendJson(res, 200, { version: await this.currentVersion(), apkUrl: null, notes: "", publishedAt: null });
        }
        return true;
      }

      if (url.pathname === "/api/updates/publish" && req.method === "POST") {
        if (!this.canPublish(req)) {
          sendJson(res, 403, { error: "Publicação permitida apenas localmente ou com PIXEL_UPDATE_TOKEN" });
          return true;
        }
        const version = String(req.headers["x-pixel-version"] ?? "").trim();
        if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
          sendJson(res, 400, { error: "Versão inválida. Use o formato 1.2.3" });
          return true;
        }
        const body = await readBody(req);
        if (body.length < 4 || body[0] !== 0x50 || body[1] !== 0x4b) {
          sendJson(res, 400, { error: "O arquivo enviado não parece ser um APK/ZIP válido" });
          return true;
        }
        const notes = decodeURIComponent(String(req.headers["x-pixel-notes"] ?? ""));
        const force = String(req.headers["x-pixel-force"] ?? "") === "1";
        await mkdir(this.dir, { recursive: true });
        const fileName = `pixel-engine-${version}.apk`;
        const filePath = path.join(this.dir, fileName);
        await writeFile(filePath, body);
        const manifest = {
          version,
          notes,
          force,
          publishedAt: new Date().toISOString(),
          apkUrl: `/api/updates/download/${encodeURIComponent(fileName)}`,
          apkSize: body.length,
          sha256: createHash("sha256").update(body).digest("hex"),
        };
        await writeFile(this.manifestPath, JSON.stringify(manifest, null, 2));
        sendJson(res, 200, { ok: true, update: manifest });
        return true;
      }

      const download = url.pathname.match(/^\/api\/updates\/download\/([^/]+)$/);
      if (download && req.method === "GET") {
        const name = path.basename(decodeURIComponent(download[1]));
        const file = path.join(this.dir, name);
        const info = await stat(file).catch(() => null);
        if (!info || !info.isFile()) {
          sendJson(res, 404, { error: "APK não encontrado" });
          return true;
        }
        res.writeHead(200, {
          "content-type": "application/vnd.android.package-archive",
          "content-length": info.size,
          "content-disposition": `attachment; filename="${name}"`,
          "cache-control": "no-store",
        });
        createReadStream(file).pipe(res);
        return true;
      }

      sendJson(res, 404, { error: "Rota de atualização não encontrada" });
      return true;
    } catch (error) {
      sendJson(res, 500, { error: error.message });
      return true;
    }
  }
}
