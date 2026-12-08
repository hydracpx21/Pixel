import { useEffect, useRef, useState } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type {
  AnimationClip,
  AssetKind,
  LogEntry,
  PhysicsInfo,
  SceneSettings,
  TrackProperty,
} from "../../engine/pro/types";
import type { AssetFolderView, StatsView, StudioSelection } from "./viewTypes";
import {
  IconArrowLeft,
  IconBolt,
  IconChevronRight,
  IconCode,
  IconCube,
  IconFilm,
  IconFolder,
  IconImage,
  IconMusic,
  IconPause,
  IconPlay,
  IconPlus,
  IconStop,
  IconTrash,
} from "../icons";

export type DockTab = "arquivos" | "materiais" | "console" | "depurador" | "animacao" | "shader" | "fisica";

const TABS: Array<{ id: DockTab; label: string }> = [
  { id: "arquivos", label: "Arquivos" },
  { id: "materiais", label: "Materiais" },
  { id: "console", label: "Saída" },
  { id: "animacao", label: "Animação" },
  { id: "shader", label: "Blueprints" },
];

const FOLDERS: Record<string, { label: string; accept?: string }> = {
  textures: { label: "Texturas", accept: "image/*" },
  materials: { label: "Materiais" },
  shaders: { label: "Shaders" },
  models: { label: "Modelos", accept: ".fbx,.obj,.dae,.gltf,.glb,.stl,.mtl,.bin,model/gltf-binary,model/gltf+json,image/*" },
  scripts: { label: "Scripts" },
  audio: { label: "Áudio", accept: "audio/*" },
};

function assetIcon(kind: AssetKind) {
  if (kind === "textures") return <IconImage size={18} />;
  if (kind === "materials") return <IconBolt size={18} />;
  if (kind === "shaders" || kind === "scripts") return <IconCode size={18} />;
  if (kind === "models") return <IconCube size={18} />;
  if (kind === "audio") return <IconMusic size={18} />;
  return <IconImage size={18} />;
}

function LogList({ logs }: { logs: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [logs.length]);
  return (
    <div className="log-list" ref={ref}>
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
  open: boolean;
  status: string;
  tone: "ready" | "playing" | "paused";
  tab: DockTab;
  onTab: (tab: DockTab) => void;
  onClose: () => void;
  engine: GameEngine | null;
  assets: AssetFolderView[];
  logs: LogEntry[];
  animations: AnimationClip[];
  selection: StudioSelection | null;
  stats: StatsView | null;
  playing: boolean;
  paused: boolean;
  physics: PhysicsInfo | null;
  sceneSettings: SceneSettings | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
  onModelFiles?: (files: File[]) => void;
  height?: number;
  onResizeStart?: (event: { clientY: number; preventDefault: () => void }) => void;
}

export function StudioDock({
  open, status, tone, tab, onTab, onClose, engine, assets, logs, animations, selection, stats, playing, paused, physics, sceneSettings, onRefresh, onNotify, onModelFiles, height, onResizeStart,
}: StudioDockProps) {
  const [folderId, setFolderId] = useState<string | null>(null);
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const folder = folderId ? assets.find((item) => item.id === folderId) : undefined;
  const total = assets.reduce((sum, item) => sum + item.items.length, 0);

  useEffect(() => {
    if (tab === "materiais") setFolderId("materials");
  }, [tab]);

  const runCommand = () => {
    const value = command.trim();
    if (!value || !engine) return;
    engine.runCommand(value);
    setHistory((current) => [...current.slice(-49), value]);
    setHistoryIndex(-1);
    setCommand("");
  };

  const importFiles = (files: File[]) => {
    const file = files[0];
    if (!engine || !folderId || !file) return;
    if (folderId === "models") {
      onModelFiles?.(files);
      return;
    }
    if (folderId === "textures") void engine.importTexture(file);
    else if (folderId === "audio") void engine.importAudio(file);
    onNotify(`Importando ${file.name}`);
    window.setTimeout(onRefresh, 250);
  };

  const createAsset = () => {
    if (!engine) return;
    if (folderId === "materials") engine.createMaterial();
    else if (folderId === "shaders") engine.createShader();
    else if (folderId === "scripts") engine.createScript();
    else if (folderId === "textures") engine.createTextureProcedural("checker", "#8ec9ff", "#3d5fa8", 256, "Textura");
    onRefresh();
  };

  return (
    <section className={`studio-dock${open ? "" : " studio-dock--closed"}`} style={open && height ? { height } : undefined}>
      {open && onResizeStart ? <div className="studio-dock__resizer" onPointerDown={onResizeStart} /> : null}
      <header className="studio-dock__tabs">
        <div className="studio-dock__tablist" role="tablist" aria-label="Painéis inferiores">
          {TABS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={`dock-tab${tab === item.id ? " is-active" : ""}`} onClick={() => onTab(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="studio-dock__status"><span className={`studio-dock__dot studio-dock__dot--${tone}`} /><span>{stats?.fps ?? 0} FPS</span><span>·</span><span>{status}</span></div>
        <button type="button" className={`studio-dock__collapse${open ? " is-open" : ""}`} onClick={onClose} aria-label={open ? "Recolher painel inferior" : "Abrir painel inferior"}><IconChevronRight size={15} /></button>
      </header>
      {open ? <div className="studio-dock__body">
        {tab === "arquivos" || tab === "materiais" ? (
          <div className="files">
            <div className="files__toolbar">
              <div className="files__breadcrumb">
                {folder ? (
                  <>
                    <button type="button" className="files__back" onClick={() => setFolderId(null)} aria-label="Voltar"><IconArrowLeft size={14} /></button>
                    <span>res://</span><IconChevronRight size={12} /><span>{FOLDERS[folder.id]?.label}</span>
                  </>
                ) : <><IconFolder size={14} /><span>res://</span></>}
              </div>
              <div className="files__actions">
                {folder && FOLDERS[folder.id]?.accept ? (
                  <>
                    <input ref={inputRef} type="file" multiple={folder.id === "models"} accept={FOLDERS[folder.id].accept} style={{ display: "none" }} onChange={(event) => { const files = Array.from(event.target.files ?? []); if (files.length > 0) importFiles(files); event.target.value = ""; }} />
                    <button type="button" className="files__refresh" onClick={() => inputRef.current?.click()} title="Importar arquivo"><IconPlus size={14} /> Importar</button>
                  </>
                ) : null}
                {folder && ["textures", "materials", "shaders", "scripts"].includes(folder.id) ? (
                  <button type="button" className="files__refresh" onClick={createAsset} title="Criar recurso"><IconPlus size={14} /> Criar</button>
                ) : null}
              </div>
            </div>
            {folder ? (
              folder.items.length === 0 ? <p className="panel-empty">Nenhum recurso em {FOLDERS[folder.id]?.label}. Use Importar ou Criar.</p> : (
                <div className="files__grid">
                  {folder.items.map((item) => (
                    <button key={item.id} type="button" className="file-card" onClick={() => { engine?.selectAsset(item.folder, item.id); onRefresh(); }}>
                      <span className={`file-card__thumb file-card__thumb--${item.folder}`}>{item.preview ? <img src={item.preview} alt={item.name} /> : assetIcon(item.folder)}</span>
                      <span className="file-card__name">{item.name}</span>
                      <span className="file-card__meta">{item.meta ?? item.folder}</span>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <>
                <div className="files__grid">
                  {assets.map((group) => (
                    <button key={group.id} type="button" className="file-card file-card--folder" onClick={() => setFolderId(group.id)}>
                      <span className="file-card__thumb file-card__folder"><IconFolder size={26} /></span>
                      <span className="file-card__name">{group.name}</span>
                      <span className="file-card__meta">{group.items.length} {group.items.length === 1 ? "item" : "itens"}</span>
                    </button>
                  ))}
                </div>
                <div className="files__status">{assets.length} pastas · {total} recursos</div>
              </>
            )}
          </div>
        ) : null}

        {tab === "console" ? (
          <div className="console">
            <LogList logs={logs} />
            <input
              className="console__input"
              value={command}
              placeholder="stats · help · play · gravity 0 -9.81 0"
              onChange={(event) => setCommand(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") runCommand();
                else if (event.key === "ArrowUp" && history.length) {
                  const index = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
                  setHistoryIndex(index);
                  setCommand(history[index] ?? "");
                } else if (event.key === "ArrowDown" && historyIndex >= 0) {
                  const index = Math.min(history.length - 1, historyIndex + 1);
                  setHistoryIndex(index);
                  setCommand(history[index] ?? "");
                }
              }}
              aria-label="Comando do console"
            />
          </div>
        ) : null}

        {tab === "depurador" ? (
          <div className="debugger">
            <div className="debugger__block">
              <h3>Renderizador</h3>
              <div className="debug-row"><span>API</span><code>{engine?.getRendererName() ?? "—"}</code></div>
              <div className="debug-row"><span>Draw calls</span><code>{stats?.drawCalls ?? 0}</code></div>
              <div className="debug-row"><span>Triângulos</span><code>{stats?.triangles ?? 0}</code></div>
              <div className="debug-row"><span>FPS</span><code>{stats?.fps ?? 0}</code></div>
              <div className="debug-row"><span>CPU</span><code>{stats?.cpuMs ?? 0} ms</code></div>
            </div>
            <div className="debugger__block">
              <h3>Cena</h3>
              <div className="debug-row"><span>Workspace</span><code>{engine?.getWorkspace().toUpperCase() ?? "—"}</code></div>
              <div className="debug-row"><span>Nós</span><code>{stats?.nodes ?? 0}</code></div>
              <div className="debug-row"><span>Corpos</span><code>{physics?.bodies.length ?? 0}</code></div>
              <div className="debug-row"><span>Colisões</span><code>{physics?.collisions ?? 0}</code></div>
              <div className="debug-row"><span>Gravidade</span><code>{sceneSettings?.gravity.join(", ") ?? "—"}</code></div>
            </div>
            <div className="debugger__block">
              <h3>Seleção</h3>
              {selection?.kind === "node" ? (
                <>
                  <div className="debug-row"><span>Nome</span><code>{selection.name}</code></div>
                  <div className="debug-row"><span>Tipo</span><code>{selection.type}</code></div>
                  <div className="debug-row"><span>Posição</span><code>{selection.position.join(", ")}</code></div>
                  <div className="debug-row"><span>Rotação</span><code>{selection.rotation.join(", ")}</code></div>
                  <div className="debug-row"><span>Escala</span><code>{selection.scale.join(", ")}</code></div>
                </>
              ) : <p className="panel-empty">Selecione um nó para inspecionar.</p>}
            </div>
          </div>
        ) : null}

        {tab === "animacao" ? <AnimationTab engine={engine} animations={animations} selection={selection} onRefresh={onRefresh} onNotify={onNotify} /> : null}
        {tab === "shader" ? <ShaderTab engine={engine} selection={selection} onRefresh={onRefresh} /> : null}
        {tab === "fisica" ? <PhysicsTab engine={engine} physics={physics} settings={sceneSettings} playing={playing} paused={paused} onRefresh={onRefresh} /> : null}
      </div> : null}
    </section>
  );
}

function AnimationTab({ engine, animations, selection, onRefresh, onNotify }: { engine: GameEngine | null; animations: AnimationClip[]; selection: StudioSelection | null; onRefresh: () => void; onNotify: (message: string) => void }) {
  const [clipId, setClipId] = useState(animations[0]?.id ?? "");
  const [time, setTime] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const clip = animations.find((item) => item.id === clipId) ?? animations[0];

  useEffect(() => {
    if (animations.length && !animations.some((item) => item.id === clipId)) setClipId(animations[0].id);
  }, [animations, clipId]);

  useEffect(() => {
    if (!engine || !clip) return;
    engine.setPreviewClip(clip.id);
    engine.setPreviewTime(0);
    setTime(0);
    setPreviewing(false);
  }, [engine, clip?.id]);

  useEffect(() => {
    if (!previewing || !clip || !engine) return;
    const interval = window.setInterval(() => {
      setTime((current) => {
        const next = current + 0.04;
        const wrapped = next > clip.duration ? (clip.loop ? next % Math.max(0.001, clip.duration) : clip.duration) : next;
        engine.setPreviewTime(wrapped);
        if (wrapped >= clip.duration && !clip.loop) setPreviewing(false);
        return wrapped;
      });
    }, 40);
    return () => window.clearInterval(interval);
  }, [previewing, clip, engine]);

  const nodeId = selection?.kind === "node" ? selection.id : null;
  const nodeName = (id: string): string => {
    const find = (nodes: Array<{ id: string; name: string; children: Array<never> }>): string | null => {
      for (const node of nodes) {
        if (node.id === id) return node.name;
        const found = find(node.children);
        if (found) return found;
      }
      return null;
    };
    return find((engine?.getTree() ?? []) as never) ?? "Nó";
  };

  const addKey = (property: TrackProperty) => {
    if (!engine || !clip || !nodeId) return;
    engine.setPreviewTime(time);
    engine.addKeyframe(clip.id, nodeId, property);
    onRefresh();
    onNotify("Keyframe criado");
  };

  if (!clip) {
    return (
      <div className="animation">
        <p className="panel-empty">Nenhuma animação nesta cena.</p>
        <button type="button" className="animation-action" onClick={() => { engine?.createClip(); onRefresh(); }}>Criar animação</button>
      </div>
    );
  }

  return (
    <div className="animation">
      <div className="animation__clips">
        {animations.map((item) => (
          <button key={item.id} type="button" className={`clip${clip.id === item.id ? " is-active" : ""}`} onClick={() => setClipId(item.id)}>
            <span className="clip__icon"><IconFilm size={14} /></span><span className="clip__text">{item.name}</span>
          </button>
        ))}
        <button type="button" className="animation-action" onClick={() => { engine?.createClip(); onRefresh(); }} title="Nova animação"><IconPlus size={14} /></button>
      </div>
      <div className="animation__transport">
        <button type="button" className={`transport-btn${previewing ? " is-active" : ""}`} onClick={() => setPreviewing((value) => !value)} title="Prévia da animação">{previewing ? <IconPause size={14} /> : <IconPlay size={14} />}</button>
        <button type="button" className="transport-btn" onClick={() => { setPreviewing(false); setTime(0); engine?.setPreviewTime(0); }} title="Parar prévia"><IconStop size={13} /></button>
        <input type="range" min={0} max={Math.max(0.1, clip.duration)} step={0.01} value={time} onChange={(event) => { const next = Number(event.target.value); setTime(next); setPreviewing(false); engine?.setPreviewTime(next); }} className="timeline-range" />
        <code className="animation__time">{time.toFixed(2)}s / {clip.duration.toFixed(2)}s</code>
        <label className="animation-field">Duração<input type="number" min={0.1} step={0.1} value={clip.duration} onChange={(event) => { engine?.updateClip(clip.id, { duration: Number(event.target.value) }); onRefresh(); }} /></label>
        <label className="animation-check"><input type="checkbox" checked={clip.loop} onChange={(event) => { engine?.updateClip(clip.id, { loop: event.target.checked }); onRefresh(); }} /> Loop</label>
        <label className="animation-check"><input type="checkbox" checked={clip.autoplay} onChange={(event) => { engine?.updateClip(clip.id, { autoplay: event.target.checked }); onRefresh(); }} /> Auto</label>
        <button type="button" className="animation-action is-danger" onClick={() => { engine?.deleteClip(clip.id); onRefresh(); }} title="Excluir animação"><IconTrash size={13} /></button>
      </div>
      <div className="animation__keys">
        {nodeId ? (
          <>
            <span>Keyframe do nó:</span>
            {(["position", "rotation", "scale", "opacity", "color", "visible"] as TrackProperty[]).map((property) => (
              <button key={property} type="button" className="animation-action" onClick={() => addKey(property)}>+ {propertyLabel(property)}</button>
            ))}
          </>
        ) : <span className="animation__hint">Selecione um nó para criar keyframes.</span>}
      </div>
      <div className="timeline">
        {clip.tracks.length === 0 ? <p className="panel-empty">Nenhuma faixa. Selecione um nó e adicione um keyframe.</p> : null}
        {clip.tracks.map((track) => (
          <div key={track.id} className="timeline__track">
            <span className="timeline__label">{nodeName(track.nodeId)} · {propertyLabel(track.property)}</span>
            <div className="timeline__lane">
              {track.keys.map((key) => (
                <button key={key.id} type="button" className="timeline__key" style={{ left: `${Math.min(100, (key.time / Math.max(0.1, clip.duration)) * 100)}%` }} title={`${key.time.toFixed(2)}s — clique para remover`} onClick={() => { engine?.removeKeyframe(clip.id, track.id, key.id); onRefresh(); }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function propertyLabel(property: TrackProperty): string {
  return { position: "Posição", rotation: "Rotação", scale: "Escala", opacity: "Opacidade", color: "Cor", visible: "Visível" }[property];
}

function ShaderTab({ engine, selection, onRefresh }: { engine: GameEngine | null; selection: StudioSelection | null; onRefresh: () => void }) {
  const shaders = engine?.getAssets().shaders ?? [];
  const selected = selection?.kind === "asset" && selection.assetKind === "shaders" ? shaders.find((item) => item.id === selection.id) : null;
  const shader = selected ?? shaders[0];
  if (!shader) return <p className="panel-empty">Nenhum shader. Crie um em Arquivos → Shaders.</p>;
  return (
    <div className="shader-editor">
      <div className="shader-editor__head">
        <div><strong>{shader.name}</strong><span>{shader.compileError ? "Erro de compilação" : "Compilado"}</span></div>
        <button type="button" className="animation-action" onClick={() => { engine?.compileShader(shader.id); onRefresh(); }}>Compilar</button>
      </div>
      <div className="shader-editor__grid">
        <label>Vertex<textarea value={shader.vertex} onChange={(event) => { engine?.updateShaderAsset(shader.id, { vertex: event.target.value }); onRefresh(); }} spellCheck={false} /></label>
        <label>Fragment<textarea value={shader.fragment} onChange={(event) => { engine?.updateShaderAsset(shader.id, { fragment: event.target.value }); onRefresh(); }} spellCheck={false} /></label>
      </div>
      <div className="shader-editor__uniforms">
        {shader.uniforms.map((uniform, index) => (
          <label key={`${uniform.name}-${index}`}>
            <span>{uniform.name}</span>
            {uniform.type === "color" ? <input type="color" value={String(uniform.value)} onChange={(event) => { const uniforms = shader.uniforms.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item); engine?.updateShaderAsset(shader.id, { uniforms }); onRefresh(); }} /> : <input value={String(uniform.value)} onChange={(event) => { const uniforms = shader.uniforms.map((item, itemIndex) => itemIndex === index ? { ...item, value: uniform.type === "float" ? Number(event.target.value) : event.target.value } : item); engine?.updateShaderAsset(shader.id, { uniforms }); onRefresh(); }} />}
          </label>
        ))}
      </div>
      {shader.compileError ? <pre className="shader-error">{shader.compileError}</pre> : null}
      {!selected ? <p className="animation__hint">Editando o primeiro shader. Selecione outro em Arquivos → Shaders.</p> : null}
    </div>
  );
}

function PhysicsTab({ engine, physics, settings, playing, paused, onRefresh }: { engine: GameEngine | null; physics: PhysicsInfo | null; settings: SceneSettings | null; playing: boolean; paused: boolean; onRefresh: () => void }) {
  if (!settings) return <p className="panel-empty">Nenhuma cena ativa.</p>;
  const set = (patch: Partial<SceneSettings>) => { engine?.setSceneSettings(patch); onRefresh(); };
  return (
    <div className="physics-panel">
      <div className="physics-panel__settings">
        <div className="physics-row"><span>Física da cena</span><button type="button" role="switch" aria-checked={settings.physicsEnabled} className={`toggle toggle--sm${settings.physicsEnabled ? " is-on" : ""}`} onClick={() => set({ physicsEnabled: !settings.physicsEnabled })}><span className="toggle__thumb" /></button></div>
        <div className="physics-row"><span>Gravidade</span>{[0, 1, 2].map((axis) => <input key={axis} type="number" className="physics-number" step={0.1} value={settings.gravity[axis]} onChange={(event) => { const gravity = [...settings.gravity] as [number, number, number]; gravity[axis] = Number(event.target.value); set({ gravity }); }} />)}</div>
        <div className="physics-row"><span>Iterações do solver</span><input type="number" className="physics-number" min={1} max={30} step={1} value={settings.physicsIterations} onChange={(event) => set({ physicsIterations: Math.max(1, Number(event.target.value)) })} /></div>
        <div className="physics-row"><span>Mostrar colisores</span><button type="button" role="switch" aria-checked={settings.physicsDebug} className={`toggle toggle--sm${settings.physicsDebug ? " is-on" : ""}`} onClick={() => set({ physicsDebug: !settings.physicsDebug })}><span className="toggle__thumb" /></button></div>
        <div className="physics-row"><span>Simulação</span><div className="inline-actions">
          {!playing ? <button type="button" className="animation-action" onClick={() => { engine?.play(); onRefresh(); }}><IconPlay size={12} /> Executar</button> : <>
            <button type="button" className="animation-action" onClick={() => { engine?.togglePause(); onRefresh(); }}>{paused ? "Retomar" : "Pausar"}</button>
            <button type="button" className="animation-action is-danger" onClick={() => { engine?.stop(); onRefresh(); }}><IconStop size={12} /> Parar</button>
          </>}
        </div></div>
      </div>
      <div className="physics-panel__bodies">
        <h3>Corpos ({physics?.bodies.length ?? 0})</h3>
        {physics?.bodies.length ? physics.bodies.map((body) => (
          <button key={body.nodeId} type="button" className="physics-body" onClick={() => { engine?.selectNode(body.nodeId); onRefresh(); }}>
            <span>{body.name}</span><code>{body.type} · {body.shape}</code>
          </button>
        )) : <p className="panel-empty">Nenhum corpo rígido. Ative “Corpo rígido” no inspetor de um nó.</p>}
      </div>
    </div>
  );
}
