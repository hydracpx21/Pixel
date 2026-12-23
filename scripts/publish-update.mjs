#!/usr/bin/env node
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
const value = (name, fallback = "") => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] ?? fallback : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const apk = value("apk");
const version = value("version");
const notes = value("notes");
const server = value("server").replace(/\/$/, "");
const token = value("token", process.env.PIXEL_UPDATE_TOKEN ?? "");
const force = flag("force");

if (!apk || !version) {
  console.error("Uso: node scripts/publish-update.mjs --apk pixel.apk --version 1.2.3 [--notes \"...\"] [--server http://localhost:12001] [--token ...] [--force]");
  process.exit(1);
}
if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
  console.error("Versão inválida. Use 1.2.3.");
  process.exit(1);
}

const bytes = await readFile(apk);
if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
  console.error("O arquivo não parece ser um APK/ZIP válido.");
  process.exit(1);
}

if (server) {
  const response = await fetch(`${server}/api/updates/publish`, {
    method: "POST",
    headers: {
      "content-type": "application/vnd.android.package-archive",
      "x-pixel-version": version,
      "x-pixel-notes": encodeURIComponent(notes),
      "x-pixel-force": force ? "1" : "0",
      ...(token ? { "x-pixel-token": token } : {}),
    },
    body: bytes,
  });
  const data = await response.json();
  if (!response.ok) {
    console.error(data.error ?? "Falha ao publicar");
    process.exit(1);
  }
  console.log(`Publicado v${version}: ${data.update.apkUrl}`);
} else {
  const downloads = path.join(process.cwd(), "public", "downloads");
  await mkdir(downloads, { recursive: true });
  const name = `pixel-engine-${version}.apk`;
  const target = path.join(downloads, name);
  await copyFile(apk, target);
  const info = await stat(target);
  await writeFile(path.join(process.cwd(), "public", "updates.json"), JSON.stringify({
    version,
    notes,
    force,
    publishedAt: new Date().toISOString(),
    apkUrl: `/downloads/${name}`,
    apkSize: info.size,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }, null, 2));
  console.log(`Manifesto estático atualizado: public/updates.json (${Math.round(info.size / 1024)} KB)`);
}

const pkgPath = path.join(process.cwd(), "package.json");
const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
if (pkg.version !== version) {
  pkg.version = version;
  await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
}
const versionPath = path.join(process.cwd(), "src", "version.ts");
await writeFile(versionPath, `export const APP_VERSION = "${version}";\n`);
console.log(`Versão do app atualizada para ${version}. Rode o build e publique o novo bundle.`);
