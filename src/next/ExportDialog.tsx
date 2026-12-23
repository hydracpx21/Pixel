import { useEffect, useRef, useState } from "react";
import { IconClose, IconDownload, IconPlay } from "../components/icons";
import type { ProjectData } from "../engine/pro/types";
import "./export.css";

interface ExportJob {
  id: string;
  status: "queued" | "running" | "done" | "error";
  progress: number;
  stage: string;
  logs: string[];
  error: string | null;
  platform: string;
  downloadUrl: string | null;
  size?: number;
}

interface ExportPlatform {
  id: string;
  name: string;
  touch: boolean;
}

export function ExportDialog({ project, onClose }: { project: ProjectData | null; onClose: () => void }) {
  const [platforms, setPlatforms] = useState<ExportPlatform[]>([{ id: "web", name: "Web (desktop)", touch: false }]);
  const [platform, setPlatform] = useState("web");
  const [title, setTitle] = useState(project?.name ?? "Pixel Engine");
  const [fullscreen, setFullscreen] = useState(true);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const poll = useRef<number | undefined>(undefined);

  useEffect(() => {
    void fetch("/api/export/platforms")
      .then((response) => response.json())
      .then((payload: { platforms?: ExportPlatform[] }) => {
        if (payload.platforms?.length) setPlatforms(payload.platforms);
      })
      .catch(() => undefined);
    return () => window.clearInterval(poll.current);
  }, []);

  useEffect(() => {
    if (!job || (job.status !== "queued" && job.status !== "running")) {
      window.clearInterval(poll.current);
      return;
    }
    window.clearInterval(poll.current);
    poll.current = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/export/jobs/${job.id}`, { cache: "no-store" });
        const payload = (await response.json()) as { job?: ExportJob; error?: string };
        if (payload.job) setJob(payload.job);
        if (!response.ok) throw new Error(payload.error ?? "Falha ao consultar exportação");
      } catch (cause) {
        setError((cause as Error).message);
        window.clearInterval(poll.current);
      }
    }, 700);
    return () => window.clearInterval(poll.current);
  }, [job?.id, job?.status]);

  const start = async () => {
    if (!project) {
      setError("O projeto ainda não terminou de carregar.");
      return;
    }
    setError(null);
    try {
      const response = await fetch("/api/export/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          project,
          platform,
          options: { title: title.trim() || project.name, fullscreen },
        }),
      });
      const payload = (await response.json()) as { job?: ExportJob; error?: string };
      if (!response.ok || !payload.job) throw new Error(payload.error ?? "Não foi possível iniciar a exportação");
      setJob(payload.job);
    } catch (cause) {
      setError((cause as Error).message);
    }
  };

  const running = job?.status === "running" || job?.status === "queued";

  return (
    <div className="re-modal-scrim" onClick={running ? undefined : onClose}>
      <div className="re-export" onClick={(event) => event.stopPropagation()}>
        <header className="re-export__head">
          <div>
            <span className="re-eyebrow">Distribuição</span>
            <h2>Exportar jogo independente</h2>
          </div>
          <button type="button" className="re-icon-btn" onClick={onClose} disabled={running} aria-label="Fechar">
            <IconClose size={17} />
          </button>
        </header>

        <div className="re-export__body">
          <div className="re-export__settings">
            <label>
              <span>Plataforma</span>
              <select value={platform} onChange={(event) => setPlatform(event.target.value)} disabled={running}>
                {platforms.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Título do jogo</span>
              <input value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} disabled={running} />
            </label>
            <label className="re-export__check">
              <input type="checkbox" checked={fullscreen} onChange={(event) => setFullscreen(event.target.checked)} disabled={running} />
              <span>Iniciar em tela cheia</span>
            </label>
            <p className="re-export__hint">
              O pacote inclui o player compilado, o projeto, a configuração e um servidor local (<code>servir.mjs</code>).
              Funciona offline em qualquer navegador moderno.
            </p>
            <button type="button" className="re-btn re-btn--primary re-export__start" onClick={() => void start()} disabled={running || !project}>
              <IconPlay size={14} /> {running ? "Exportando…" : "Gerar pacote"}
            </button>
          </div>

          <div className="re-export__progress">
            <div className="re-export__status">
              <span>{job ? job.stage : "Pronto para exportar"}</span>
              <strong>{job?.progress ?? 0}%</strong>
            </div>
            <div className="re-export__bar">
              <i style={{ width: `${job?.progress ?? 0}%` }} className={job?.status === "error" ? "is-error" : job?.status === "done" ? "is-done" : ""} />
            </div>
            {error ? <p className="re-export__error">{error}</p> : null}
            {job?.error ? <p className="re-export__error">{job.error}</p> : null}
            {job?.status === "done" && job.downloadUrl ? (
              <a className="re-btn re-btn--primary re-export__download" href={job.downloadUrl} download>
                <IconDownload size={15} /> Baixar ZIP {job.size ? `(${Math.round(job.size / 1024)} KB)` : ""}
              </a>
            ) : null}
            <pre className="re-export__logs">{job?.logs.join("\n") ?? "Os logs da compilação aparecerão aqui."}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
