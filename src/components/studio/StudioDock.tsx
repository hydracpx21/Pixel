import { useEffect, useRef, useState } from "react";
import type {
  AnimationInfo,
  AssetFolder,
  AssetItem,
  EngineStats,
  LogEntry,
  SelectionInfo,
} from "../../engine/PixelEngine";
import {
  IconArrowLeft,
  IconChevronRight,
  IconClose,
  IconCube,
  IconFilm,
  IconFolder,
  IconGrid,
  IconImage,
  IconLayers,
  IconPause,
  IconPlay,
  IconSphere,
  IconStop,
} from "../icons";

export type DockTab = "arquivos" | "saida" | "console" | "depurador" | "animacao";

const TABS: Array<{ id: DockTab; label: string }> = [
  { id: "arquivos", label: "Arquivos" },
  { id: "saida", label: "Saída" },
  { id: "console", label: "Console" },
  { id: "depurador", label: "Depurador" },
  { id: "animacao", label: "Animação" },
];

function assetIcon(kind: AssetItem["kind"]) {
  switch (kind) {
    case "scene":
      return <IconFilm size={18} />;
    case "model":
      return <IconCube size={18} />;
    case "material":
      return <IconSphere size={18} />;
    default:
      return <IconImage size={18} />;
  }
}

function LogList({ logs, compact }: { logs: LogEntry[]; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [logs.length]);

  return (
    <div className={`log-list${compact ? " log-list--compact" : ""}`} ref={ref}>
      {logs.length === 0 ? <p className="panel-empty">Nenhuma saída ainda.</p> : null}
      {logs.map((entry) => (
        <div key={entry.id} className={`log-line log-line--${entry.level}`}>
          <span className="log-line__time">{entry.time}</span>
          <span className="log-line__dot" />
          <span className="log-line__message">{entry.message}</span>
        </div>
      ))}
    </div>
  );
}

interface StudioDockProps {
  tab: DockTab;
  onTab: (tab: DockTab) => void;
  onClose: () => void;
  assets: AssetFolder[];
  logs: LogEntry[];
  animations: AnimationInfo[];
  selection: SelectionInfo | null;
  stats: EngineStats | null;
  playing: boolean;
  paused: boolean;
  debug: { tool: string; shading: string; camera: string; grid: boolean; zoom: number };
  onAssetOpen: (item: AssetItem) => void;
  onCommand: (command: string) => void;
  onToggleAnimation: (id: string) => void;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
}

export function StudioDock({
  tab,
  onTab,
  onClose,
  assets,
  logs,
  animations,
  selection,
  stats,
  playing,
  paused,
  debug,
  onAssetOpen,
  onCommand,
  onToggleAnimation,
  onPlay,
  onPause,
  onStop,
}: StudioDockProps) {
  const [folderId, setFolderId] = useState<string | null>(null);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const folder = folderId ? assets.find((item) => item.id === folderId) : undefined;
  const total = assets.reduce((sum, item) => sum + item.items.length, 0);

  const runCommand = () => {
    const value = command.trim();
    if (!value) return;
    onCommand(value);
    setHistory((current) => [value, ...current].slice(0, 40));
    setHistoryIndex(-1);
    setCommand("");
  };

  return (
    <section className="studio-dock">
      <div className="studio-dock__tabs">
        <div className="studio-dock__tablist" role="tablist" aria-label="Painéis inferiores">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`dock-tab${tab === item.id ? " is-active" : ""}`}
              onClick={() => onTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel inferior">
          <IconClose size={15} />
        </button>
      </div>

      <div className="studio-dock__body">
        {tab === "arquivos" ? (
          <div className="files">
            <div className="files__toolbar">
              <button
                type="button"
                className="files__back"
                disabled={!folder}
                onClick={() => setFolderId(null)}
                aria-label="Voltar"
              >
                <IconArrowLeft size={16} />
              </button>
              <button type="button" className="files__refresh" onClick={() => setFolderId(null)} aria-label="Atualizar">
                <IconLayers size={15} />
              </button>
              <div className="files__breadcrumb">
                <span>res://</span>
                <IconChevronRight size={12} />
                <span>Assets</span>
                {folder ? (
                  <>
                    <IconChevronRight size={12} />
                    <strong>{folder.name}</strong>
                  </>
                ) : null}
              </div>
              <div className="files__actions">
                <button
                  type="button"
                  className={`files__view${view === "grid" ? " is-active" : ""}`}
                  onClick={() => setView("grid")}
                  aria-label="Visualizar em grade"
                >
                  <IconGrid size={16} />
                </button>
                <button
                  type="button"
                  className={`files__view${view === "list" ? " is-active" : ""}`}
                  onClick={() => setView("list")}
                  aria-label="Visualizar em lista"
                >
                  <IconLayers size={16} />
                </button>
              </div>
            </div>

            {view === "grid" ? (
              <div className="files__grid">
                {!folder
                  ? assets.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="file-card file-card--folder"
                        onDoubleClick={() => setFolderId(item.id)}
                        onClick={() => setFolderId(item.id)}
                      >
                        <span className="file-card__folder">
                          <IconFolder size={34} />
                        </span>
                        <span className="file-card__name">{item.name}</span>
                        <span className="file-card__meta">{item.items.length} itens</span>
                      </button>
                    ))
                  : folder.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="file-card"
                        onClick={() => onAssetOpen(item)}
                        title={item.name}
                      >
                        <span className={`file-card__thumb file-card__thumb--${item.kind}`}>{assetIcon(item.kind)}</span>
                        <span className="file-card__name">{item.name}</span>
                        <span className="file-card__meta">{item.kind}</span>
                      </button>
                    ))}
              </div>
            ) : (
              <div className="files__list">
                {!folder
                  ? assets.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="file-row"
                        onClick={() => setFolderId(item.id)}
                      >
                        <IconFolder size={16} />
                        <span>{item.name}</span>
                        <em>{item.items.length} itens</em>
                      </button>
                    ))
                  : folder.items.map((item) => (
                      <button key={item.id} type="button" className="file-row" onClick={() => onAssetOpen(item)}>
                        {assetIcon(item.kind)}
                        <span>{item.name}</span>
                        <em>{item.kind}</em>
                      </button>
                    ))}
              </div>
            )}

            <div className="files__status">
              {folder ? `${folder.items.length} itens` : `${assets.length} pastas · ${total} itens`}
            </div>
          </div>
        ) : null}

        {tab === "saida" ? <LogList logs={logs} /> : null}

        {tab === "console" ? (
          <div className="console">
            <LogList logs={logs} compact />
            <div className="console__input">
              <span>&gt;</span>
              <input
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") runCommand();
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    const next = Math.min(history.length - 1, historyIndex + 1);
                    if (next >= 0 && history[next] !== undefined) {
                      setHistoryIndex(next);
                      setCommand(history[next]);
                    }
                  }
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    const next = Math.max(-1, historyIndex - 1);
                    setHistoryIndex(next);
                    setCommand(next >= 0 ? history[next] : "");
                  }
                }}
                placeholder="Digite um comando (help)"
                aria-label="Comando do console"
                spellCheck={false}
              />
              <button type="button" onClick={runCommand}>
                Executar
              </button>
            </div>
          </div>
        ) : null}

        {tab === "depurador" ? (
          <div className="debugger">
            <div className="debugger__block">
              <h3>Objeto selecionado</h3>
              {selection ? (
                <dl>
                  <div>
                    <dt>Nome</dt>
                    <dd>{selection.name}</dd>
                  </div>
                  <div>
                    <dt>ID</dt>
                    <dd>{selection.id}</dd>
                  </div>
                  <div>
                    <dt>Tipo</dt>
                    <dd>{selection.type}</dd>
                  </div>
                  <div>
                    <dt>Posição</dt>
                    <dd>{selection.position.map((value) => value.toFixed(2)).join(", ")}</dd>
                  </div>
                  <div>
                    <dt>Visível</dt>
                    <dd>{selection.visible ? "sim" : "não"}</dd>
                  </div>
                </dl>
              ) : (
                <p className="panel-empty">Nenhum objeto selecionado.</p>
              )}
            </div>
            <div className="debugger__block">
              <h3>Renderizador</h3>
              <dl>
                <div>
                  <dt>Triângulos</dt>
                  <dd>{stats?.triangles ?? 0}</dd>
                </div>
                <div>
                  <dt>Chamadas</dt>
                  <dd>{stats?.drawCalls ?? 0}</dd>
                </div>
                <div>
                  <dt>Câmera</dt>
                  <dd>{debug.camera}</dd>
                </div>
                <div>
                  <dt>Sombreamento</dt>
                  <dd>{debug.shading}</dd>
                </div>
                <div>
                  <dt>Ferramenta</dt>
                  <dd>{debug.tool}</dd>
                </div>
                <div>
                  <dt>Zoom</dt>
                  <dd>{debug.zoom}%</dd>
                </div>
                <div>
                  <dt>Grade</dt>
                  <dd>{debug.grid ? "visível" : "oculta"}</dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}

        {tab === "animacao" ? (
          <div className="animation">
            <div className="animation__transport">
              <button type="button" className="transport-btn transport-btn--play" onClick={onPlay} aria-label="Reproduzir">
                <IconPlay size={15} />
              </button>
              <button
                type="button"
                className={`transport-btn${paused ? " is-active" : ""}`}
                onClick={onPause}
                disabled={!playing}
                aria-label="Pausar"
              >
                <IconPause size={15} />
              </button>
              <button type="button" className="transport-btn" onClick={onStop} disabled={!playing} aria-label="Parar">
                <IconStop size={14} />
              </button>
              <span className="animation__hint">Animações do ambiente em tempo real</span>
            </div>
            <div className="animation__clips">
              {animations.map((clip) => (
                <div key={clip.id} className="clip">
                  <span className="clip__icon">
                    <IconFilm size={16} />
                  </span>
                  <div className="clip__text">
                    <strong>{clip.name}</strong>
                    <span>{clip.description}</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={clip.enabled}
                    aria-label={`Alternar ${clip.name}`}
                    className={`toggle toggle--sm${clip.enabled ? " is-on" : ""}`}
                    onClick={() => onToggleAnimation(clip.id)}
                  >
                    <span className="toggle__thumb" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
