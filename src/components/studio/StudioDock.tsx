import { useEffect, useRef, useState } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { AnimationClip, LogEntry, PhysicsInfo, SceneSettings } from "../../engine/pro/types";
import type { AssetFolderView, StatsView, StudioSelection } from "./viewTypes";
import { FileExplorer } from "./FileExplorer";
import { AnimationStudio } from "./AnimationStudio";
import { PluginsPanel } from "./PluginsPanel";
import { UI_RESOURCES } from "../../engine/pro/uiResources";
import { TerrainPanel } from "../../next/TerrainPanel";
import {
  IconChevronDown,
  IconChevronRight,
  IconCheck,
  IconClose,
  IconCode,
  IconCube,
  IconFilm,
  IconGrid,
  IconLayers,
  IconPlay,
  IconPlus,
  IconSave,
  IconStop,
  IconTrash,
} from "../icons";

export type DockTab = "arquivos" | "plugins" | "materiais" | "console" | "depurador" | "animacao" | "shader" | "scripts" | "fisica" | "2d" | "terreno";

const TABS: Array<{ id: DockTab; label: string }> = [
  { id: "arquivos", label: "Explorador" },
  { id: "plugins", label: "Plugins" },
  { id: "animacao", label: "Animação" },
  { id: "2d", label: "Recursos 2D" },
  { id: "materiais", label: "Materiais" },
  { id: "console", label: "Saída" },
  { id: "depurador", label: "Depurador" },
  { id: "shader", label: "Shaders" },
  { id: "fisica", label: "Física" },
  { id: "terreno", label: "Terreno" },
];

const DEFAULT_LAYOUT: Array<{ id: DockTab; width: number; minimized: boolean }> = [
  { id: "arquivos", width: 440, minimized: false },
];

const LAYOUT_KEY = "pixel_studio_dock_layout_v2";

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
  hidden?: boolean;
  onResizeStart?: (event: { clientY: number; preventDefault: () => void }) => void;
  tabs?: DockTab[];
}

export function StudioDock({
  open, status, tone, tab, onTab, onClose, engine, logs, animations, selection, stats, playing, paused, physics, sceneSettings, onRefresh, onNotify, onModelFiles, height, hidden = false, onResizeStart, tabs,
}: StudioDockProps) {
  const available = tabs && tabs.length > 0 ? TABS.filter((item) => tabs.includes(item.id)) : TABS;
  const [layout, setLayout] = useState<Array<{ id: DockTab; width: number; minimized: boolean }>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null") as Array<{ id: DockTab; width: number; minimized: boolean }> | null;
      if (Array.isArray(saved) && saved.length) {
        const valid = saved.filter((panel) => available.some((item) => item.id === panel.id));
        if (valid.length) return valid;
      }
    } catch { /* ignore invalid layout */ }
    return available.length === TABS.length ? DEFAULT_LAYOUT : [{ id: available[0].id, width: 460, minimized: false }];
  });
  const [active, setActive] = useState<DockTab>(tab);
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 820px)").matches);
  const [panelMenu, setPanelMenu] = useState(false);
  const [draggedPanel, setDraggedPanel] = useState<DockTab | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  }, [layout]);

  const singlePanel = (id: DockTab, current: Array<{ id: DockTab; width: number; minimized: boolean }>) => {
    const existing = current.find((panel) => panel.id === id);
    return [{ id, width: existing?.width ?? 460, minimized: false }];
  };

  useEffect(() => {
    setActive(tab);
    if (!open) return;
    setLayout((current) => singlePanel(tab, current));
  }, [tab, open]);

  const openPanel = (id: DockTab) => {
    setActive(id);
    setLayout((current) => singlePanel(id, current));
    if (!open) onTab(id);
  };

  const closePanel = (id: DockTab) => {
    setLayout((current) => {
      const next = current.filter((panel) => panel.id !== id);
      return next.length ? next : [{ id: "arquivos", width: 440, minimized: false }];
    });
    if (active === id) {
      const next = layout.find((panel) => panel.id !== id);
      if (next) setActive(next.id);
    }
  };

  const toggleMinimize = (id: DockTab) => {
    setLayout((current) => current.map((panel) => (panel.id === id ? { ...panel, minimized: !panel.minimized } : panel)));
  };

  const beginPanelResize = (id: DockTab, event: { clientX: number; preventDefault: () => void }) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = layout.find((panel) => panel.id === id)?.width ?? 440;
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => {
      setLayout((current) => current.map((panel) => (panel.id === id ? { ...panel, width: Math.min(900, Math.max(260, startWidth + moveEvent.clientX - startX)) } : panel)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("is-resizing-panels");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const reorder = (from: DockTab, to: DockTab) => {
    if (from === to) return;
    setLayout((current) => {
      const fromIndex = current.findIndex((panel) => panel.id === from);
      const toIndex = current.findIndex((panel) => panel.id === to);
      if (fromIndex < 0 || toIndex < 0) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const visiblePanels = compact ? layout.filter((panel) => panel.id === active) : layout;
  const panelLabel = (id: DockTab) => TABS.find((item) => item.id === id)?.label ?? id;

  const renderPanel = (id: DockTab) => {
    if (id === "arquivos") return <FileExplorer engine={engine} onRefresh={onRefresh} onNotify={onNotify} onModelFiles={(files) => onModelFiles?.(files)} onOpenAnimation={() => openPanel("animacao")} />;
    if (id === "plugins") return <PluginsPanel engine={engine} onRefresh={onRefresh} onNotify={onNotify} />;
    if (id === "materiais") return <FileExplorer engine={engine} initialKind="materials" onRefresh={onRefresh} onNotify={onNotify} onModelFiles={(files) => onModelFiles?.(files)} onOpenAnimation={() => openPanel("animacao")} />;
    if (id === "animacao") return <AnimationStudio engine={engine} clips={animations} selection={selection} onRefresh={onRefresh} onNotify={onNotify} />;
    if (id === "2d") return <UIResourcesPanel engine={engine} onRefresh={onRefresh} onNotify={onNotify} />;
    if (id === "terreno") return <TerrainPanel engine={engine} selection={selection} onRefresh={onRefresh} onNotify={onNotify} />;
    if (id === "console") return <ConsolePanel engine={engine} logs={logs} />;
    if (id === "depurador") return <DebuggerPanel engine={engine} stats={stats} physics={physics} sceneSettings={sceneSettings} selection={selection} />;
    if (id === "shader") return <ShaderTab engine={engine} selection={selection} onRefresh={onRefresh} onNotify={onNotify} />;
    if (id === "scripts") return <ScriptsPanel engine={engine} selection={selection} onRefresh={onRefresh} onNotify={onNotify} />;
    return <PhysicsTab engine={engine} physics={physics} settings={sceneSettings} playing={playing} paused={paused} onRefresh={onRefresh} />;
  };

  if (hidden) return null;

  return (
    <section className={`studio-dock${open ? "" : " studio-dock--closed"}`} style={open && height ? { height } : undefined}>
      {open && onResizeStart ? <div className="studio-dock__resizer" onPointerDown={onResizeStart} /> : null}
      <header className="studio-dock__tabs">
        <div className="studio-dock__tablist" role="tablist" aria-label="Painéis inferiores">
          {available.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={active === item.id && open} className={`dock-tab${active === item.id && open ? " is-active" : ""}`} onClick={() => { openPanel(item.id); if (open && active === item.id) onTab(item.id); }}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="studio-dock__status"><span className={`studio-dock__dot studio-dock__dot--${tone}`} /><span>{stats?.fps ?? 0} FPS</span><span>·</span><span>{status}</span></div>
        <div className="studio-dock__layout">
          <button type="button" className={`studio-dock__icon${panelMenu ? " is-active" : ""}`} onClick={() => setPanelMenu((value) => !value)} title="Gerenciar painéis" aria-label="Gerenciar painéis"><IconLayers size={14} /></button>
          <button type="button" className={`studio-dock__collapse${open ? " is-open" : ""}`} onClick={onClose} aria-label={open ? "Recolher painel inferior" : "Abrir painel inferior"}><IconChevronRight size={15} /></button>
        </div>
        {panelMenu ? (
          <div className="dock-panel-menu">
            {available.map((item) => {
              const isOpen = layout.some((panel) => panel.id === item.id);
              return (
                <button key={item.id} type="button" className="dock-panel-menu__item" onClick={() => { if (isOpen) closePanel(item.id); else openPanel(item.id); }}>
                  <span className={isOpen ? "is-checked" : ""}>{isOpen ? "✓" : ""}</span>{item.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </header>
      {open ? (
        <div className={`studio-dock__body dock-panels${compact ? " dock-panels--compact" : ""}`}>
          {visiblePanels.map((panel) => (
            <div
              key={panel.id}
              className={`dock-panel${panel.minimized ? " is-minimized" : ""}${active === panel.id ? " is-active" : ""}`}
              style={compact ? undefined : { width: panel.minimized ? 44 : panel.width }}
              onDragOver={(event) => { if (draggedPanel) event.preventDefault(); }}
              onDrop={() => { if (draggedPanel) { reorder(draggedPanel, panel.id); setDraggedPanel(null); } }}
            >
              <header
                className="dock-panel__head"
                draggable
                onDragStart={(event) => { setDraggedPanel(panel.id); event.dataTransfer.setData("application/x-pixel-dock", panel.id); event.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => setDraggedPanel(null)}
                onClick={() => setActive(panel.id)}
              >
                <span className="dock-panel__grip">⋮⋮</span>
                <span className="dock-panel__title">{panelLabel(panel.id)}</span>
                <div className="dock-panel__controls">
                  <button type="button" onClick={(event) => { event.stopPropagation(); toggleMinimize(panel.id); }} title={panel.minimized ? "Restaurar painel" : "Minimizar painel"} aria-label={panel.minimized ? "Restaurar painel" : "Minimizar painel"}>{panel.minimized ? <IconChevronDown size={13} /> : <IconChevronRight size={13} />}</button>
                  <button type="button" onClick={(event) => { event.stopPropagation(); closePanel(panel.id); }} title="Fechar painel" aria-label="Fechar painel"><IconClose size={12} /></button>
                </div>
              </header>
              {!panel.minimized ? <div className="dock-panel__content">{renderPanel(panel.id)}</div> : null}
              {!compact && !panel.minimized ? <div className="dock-panel__resizer" onPointerDown={(event) => beginPanelResize(panel.id, event)} /> : null}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function UIResourcesPanel({ engine, onRefresh, onNotify }: { engine: GameEngine | null; onRefresh: () => void; onNotify: (message: string) => void }) {
  const workspace = engine?.getWorkspace() ?? "3d";
  const add = (kind: (typeof UI_RESOURCES)[number]["kind"]) => {
    if (!engine) return;
    if (workspace !== "2d") {
      onNotify("Abra ou crie uma cena 2D para usar recursos de UI.");
      return;
    }
    engine.addUI(kind);
    onNotify(`${UI_RESOURCES.find((item) => item.kind === kind)?.label ?? "Recurso"} adicionado à cena 2D`);
    onRefresh();
  };
  return (
    <div className="ui-resources">
      <header className="ui-resources__head">
        <div><strong>Recursos 2D</strong><span>{workspace === "2d" ? "Clique para adicionar à cena ativa." : "Cena 3D ativa. Alterne para uma cena 2D."}</span></div>
        <div className="ui-resources__actions">
          <button type="button" className="anim-button" onClick={() => { engine?.setWorkspace("2d"); onRefresh(); }}><IconGrid size={13} /> Ir para 2D</button>
          <button type="button" className="anim-button" onClick={() => { engine?.createScene("2d"); onRefresh(); }}><IconPlus size={13} /> Nova cena 2D</button>
        </div>
      </header>
      <div className="ui-resources__grid">
        {UI_RESOURCES.map((resource) => (
          <button key={resource.kind} type="button" className={`ui-resource${workspace !== "2d" ? " is-disabled" : ""}`} onClick={() => add(resource.kind)} title={resource.description}>
            <span className={`ui-resource__icon ui-resource__icon--${resource.kind}`}>{resource.kind === "camera2d" ? <IconGrid size={18} /> : resource.kind === "animation2d" ? <IconFilm size={18} /> : resource.kind === "tilemap" ? <IconGrid size={18} /> : <IconCube size={18} />}</span>
            <span className="ui-resource__label">{resource.label}</span>
            <span className="ui-resource__desc">{resource.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ConsolePanel({ engine, logs }: { engine: GameEngine | null; logs: LogEntry[] }) {
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const runCommand = () => {
    const value = command.trim();
    if (!value || !engine) return;
    engine.runCommand(value);
    setHistory((current) => [...current.slice(-49), value]);
    setHistoryIndex(-1);
    setCommand("");
  };
  return (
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
  );
}

function DebuggerPanel({ engine, stats, physics, sceneSettings, selection }: { engine: GameEngine | null; stats: StatsView | null; physics: PhysicsInfo | null; sceneSettings: SceneSettings | null; selection: StudioSelection | null }) {
  return (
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
  );
}

export function ScriptsPanel({ engine, selection, onRefresh, onNotify, full = false }: { engine: GameEngine | null; selection: StudioSelection | null; onRefresh: () => void; onNotify: (message: string) => void; full?: boolean }) {
  const scripts = engine?.getAssets().scripts ?? [];
  const selectedAssetScript = selection?.kind === "asset" && selection.assetKind === "scripts" ? selection.id : null;
  const [activeId, setActiveId] = useState<string | null>(selectedAssetScript);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const active = scripts.find((script) => script.id === activeId) ?? scripts[0];
  const selectedNode = selection?.kind === "node" ? selection.node : null;
  const selectedModelId = selectedNode?.mesh?.primitive === "model"
    ? selectedNode.mesh.modelAssetId
    : selection?.kind === "asset" && selection.assetKind === "models" ? selection.id : null;
  const model = selectedModelId ? engine?.getAssets().models.find((item) => item.id === selectedModelId) : null;
  const attachedToNode = Boolean(active && selectedNode?.scripts.some((ref) => ref.assetId === active.id));
  const attachedToModel = Boolean(active && model?.scripts?.includes(active.id));

  useEffect(() => {
    if (selectedAssetScript) setActiveId(selectedAssetScript);
  }, [selectedAssetScript]);

  useEffect(() => {
    setDraft(active?.code ?? "");
  }, [active?.id, active?.code]);

  const save = () => {
    if (!active) return;
    engine?.updateScriptAsset(active.id, { code: draft });
    onRefresh();
    onNotify("Script salvo");
  };

  const create = () => {
    const id = engine?.createScript("script.js");
    if (!id) return;
    setActiveId(id);
    onRefresh();
    onNotify("Script criado");
  };

  const remove = (script: { id: string; name: string }) => {
    if (!window.confirm(`Excluir o script ${script.name}?`)) return;
    engine?.deleteScript(script.id);
    if (activeId === script.id) setActiveId(null);
    onRefresh();
    onNotify("Script excluído");
  };

  const attachNode = () => {
    if (!active || !selectedNode) return;
    engine?.addScriptToNode(selectedNode.id, active.id);
    onRefresh();
    onNotify(`Script anexado a ${selectedNode.name}`);
  };

  const attachModel = () => {
    if (!active || !selectedModelId) return;
    engine?.setModelScript(selectedModelId, active.id, true);
    if (selectedNode && !attachedToNode) engine?.addScriptToNode(selectedNode.id, active.id);
    onRefresh();
    onNotify("Script anexado ao modelo");
  };

  const removeNode = () => {
    if (!active || !selectedNode) return;
    engine?.removeScriptFromNode(selectedNode.id, active.id);
    onRefresh();
    onNotify("Script removido do nó");
  };

  const removeModel = () => {
    if (!active || !selectedModelId) return;
    engine?.setModelScript(selectedModelId, active.id, false);
    if (selectedNode) engine?.removeScriptFromNode(selectedNode.id, active.id);
    onRefresh();
    onNotify("Script removido do modelo");
  };

  const lines = Math.max(1, draft.split("\n").length);
  return (
    <div className={`scripts-editor${full ? " scripts-editor--full" : ""}${expanded ? " scripts-editor--expanded" : ""}`}>
      <aside className="scripts-editor__list">
        <div className="scripts-editor__list-head">
          <strong>JavaScript</strong>
          <button type="button" className="animation-action" onClick={create}><IconPlus size={12} /> Novo</button>
        </div>
        {scripts.length === 0 ? <p className="panel-empty">Nenhum script. Crie um para programar o jogo.</p> : null}
        {scripts.map((script) => (
          <div key={script.id} className="scripts-editor__row">
            <button type="button" className={`scripts-editor__item${script.id === active?.id ? " is-active" : ""}`} onClick={() => setActiveId(script.id)}>
              <IconCode size={13} />
              <span>{script.name}</span>
              <i className={script.compileError ? "is-error" : "is-ok"} />
            </button>
            <button type="button" className="scripts-editor__trash" onClick={() => remove(script)} title={`Excluir ${script.name}`} aria-label={`Excluir ${script.name}`}><IconTrash size={13} /></button>
          </div>
        ))}
      </aside>
      <section className="scripts-editor__main">
        {active ? (
          <>
            <header className="scripts-editor__toolbar">
              <div className="scripts-editor__title"><strong>{active.name}</strong><span className={active.compileError ? "is-error" : "is-ok"}>{active.compileError ? "Erro de sintaxe" : "Pronto"}</span></div>
              <div className="scripts-editor__actions">
                <button type="button" className="animation-action" onClick={save} title="Salvar script (Ctrl+S)"><IconSave size={12} /> Salvar</button>
                <button type="button" className="animation-action" onClick={() => { engine?.play(); onRefresh(); }}><IconPlay size={12} /> Executar</button>
                <button type="button" className="animation-action is-danger" onClick={() => { engine?.stop(); onRefresh(); }}><IconStop size={12} /> Parar</button>
                <button type="button" className={`animation-action${expanded ? " is-active" : ""}`} onClick={() => setExpanded((value) => !value)}>{expanded ? "Sair da tela cheia" : "Tela cheia"}</button>
              </div>
            </header>
            <div className="scripts-editor__code">
              <div ref={gutterRef} className="scripts-editor__gutter" aria-hidden="true">
                {Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}
              </div>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onScroll={(event) => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
                onBlur={save}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); save(); return; }
                  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); save(); engine?.play(); onRefresh(); return; }
                  if (event.key === "Tab") {
                    event.preventDefault();
                    const field = event.currentTarget;
                    const start = field.selectionStart;
                    const end = field.selectionEnd;
                    setDraft((current) => `${current.slice(0, start)}  ${current.slice(end)}`);
                    requestAnimationFrame(() => { field.selectionStart = field.selectionEnd = start + 2; });
                  }
                }}
                spellCheck={false}
                wrap="off"
                aria-label="Código do script"
              />
            </div>
            <footer className="scripts-editor__footer">
              <span>{lines} linhas · sem limite · JavaScript</span>
              <div className="scripts-editor__attach">
                {selectedNode ? <button type="button" className={`animation-action${attachedToNode ? " is-active" : ""}`} onClick={attachedToNode ? removeNode : attachNode}><IconCheck size={12} /> {attachedToNode ? "Remover do nó" : "Anexar ao nó"}</button> : <span>Selecione um nó para anexar.</span>}
                {model ? <button type="button" className={`animation-action${attachedToModel ? " is-active" : ""}`} onClick={attachedToModel ? removeModel : attachModel}><IconCube size={12} /> {attachedToModel ? "Remover do modelo" : "Anexar ao modelo"}</button> : null}
              </div>
            </footer>
            {active.compileError ? <pre className="shader-error">{active.compileError}</pre> : null}
          </>
        ) : (
          <div className="scripts-editor__empty">
            <IconCode size={30} />
            <strong>Nenhum script aberto</strong>
            <p>Crie um script JavaScript para adicionar lógica, eventos e comportamento aos nós da cena.</p>
            <button type="button" className="animation-action" onClick={create}><IconPlus size={12} /> Criar script</button>
          </div>
        )}
      </section>
    </div>
  );
}

function ShaderTab({ engine, selection, onRefresh, onNotify }: { engine: GameEngine | null; selection: StudioSelection | null; onRefresh: () => void; onNotify: (message: string) => void }) {
  const shaders = engine?.getAssets().shaders ?? [];
  const selected = selection?.kind === "asset" && selection.assetKind === "shaders" ? shaders.find((item) => item.id === selection.id) : null;
  const shader = selected ?? shaders[0];
  if (!shader) {
    return (
      <div className="scripts-editor__empty">
        <IconCode size={30} />
        <strong>Nenhum shader criado</strong>
        <p>Shaders controlam como materiais e efeitos são desenhados pela GPU. Crie um para editar vertex e fragment.</p>
        <button type="button" className="animation-action" onClick={() => { engine?.createShader("Shader"); onRefresh(); onNotify("Shader criado"); }}><IconPlus size={12} /> Criar shader</button>
      </div>
    );
  }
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
