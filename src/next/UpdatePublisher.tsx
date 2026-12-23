import { useRef, useState } from "react";
import { APP_VERSION } from "../engine/appUpdates";
import { IconArrowRight, IconDownload } from "../components/icons";

const nextVersion = (version: string): string => {
  const parts = version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  parts[parts.length - 1] += 1;
  return parts.join(".");
};

const formatSize = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export function UpdatePublisher() {
  const [version, setVersion] = useState(() => nextVersion(APP_VERSION));
  const [notes, setNotes] = useState("");
  const [force, setForce] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const publish = async () => {
    if (!file) {
      setResult("Selecione o APK antes de publicar.");
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/updates/publish", {
        method: "POST",
        headers: {
          "content-type": "application/vnd.android.package-archive",
          "x-pixel-version": version,
          "x-pixel-notes": encodeURIComponent(notes),
          "x-pixel-force": force ? "1" : "0",
        },
        body: await file.arrayBuffer(),
      });
      const data = await response.json() as { update?: { version: string; apkUrl: string }; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Falha ao publicar");
      setResult(`v${data.update?.version ?? version} publicado · ${formatSize(file.size)}. O app vai detectar na próxima checagem.`);
    } catch (error) {
      setResult((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="re-update-publisher">
      <header>
        <div>
          <span className="re-eyebrow">Distribuição</span>
          <h2>Atualizações do aplicativo</h2>
          <p>Publique um APK assinado no servidor. A Pixel Engine compara a versão e mostra o aviso de atualização.</p>
        </div>
        <span className="re-update-publisher__current">Atual: v{APP_VERSION}</span>
      </header>
      <div className="re-update-publisher__grid">
        <label>Nova versão
          <input value={version} onChange={(event) => setVersion(event.target.value)} placeholder="1.2.3" />
        </label>
        <label>Arquivo APK
          <input
            ref={inputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              setFile(next);
              setResult(null);
            }}
          />
        </label>
      </div>
      <label>Notas da atualização
        <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="O que mudou nesta versão?" />
      </label>
      <label className="re-update-publisher__check">
        <input type="checkbox" checked={force} onChange={(event) => setForce(event.target.checked)} />
        Atualização obrigatória
      </label>
      <div className="re-update-publisher__actions">
        <button type="button" className="re-btn re-btn--ghost" onClick={() => inputRef.current?.click()}><IconDownload size={14} /> Escolher APK</button>
        <button type="button" className="re-btn re-btn--primary" onClick={() => void publish()} disabled={busy || !file}>
          <IconArrowRight size={14} /> {busy ? "Publicando..." : "Publicar atualização"}
        </button>
        {file ? <span>{file.name} · {formatSize(file.size)}</span> : null}
      </div>
      {result ? <p className="re-update-publisher__result">{result}</p> : null}
    </section>
  );
}
