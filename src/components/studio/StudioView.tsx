import { useEffect, useRef, useState } from "react";
import {
  PixelEngine,
  type AnimationInfo,
  type AssetFolder,
  type AssetItem,
  type CameraMode,
  type EngineStats,
  type LogEntry,
  type SelectionInfo,
  type ShadingMode,
  type ToolMode,
  type TreeNode,
} from "../../engine/PixelEngine";
import type { Project } from "../../data/projects";
import {
  IconBolt,
  IconChevronDown,
  IconClose,
  IconCube,
  IconCursor,
  IconGrid,
  IconCamera,
  IconWireframe,
  IconLayers,
  IconMaximize,
  IconMinimize,
  IconMove,
  IconPause,
  IconPlay,
  IconPlus,
  IconRedo,
  IconRefresh,
  IconRotate,
  IconSave,
  IconScale,
  IconSphere,
  IconStop,
  IconSun,
  IconPanelBottom,
  IconPanelLeft,
  IconPanelRight,
  IconUndo,
  IconDots,
} from "../icons";
import { HierarchyPanel, InspectorPanel, ManipulatePanel, PerformancePanel, StudioStatusBar } from "./StudioPanels";
import { StudioDock, type DockTab } from "./StudioDock";
import type { TransformPatch } from "./TransformFields";
import { PixelMark } from "../icons";

type MenuEntry =
  | { label: string; shortcut?: string; action: () => void; disabled?: boolean; danger?: boolean }
  | "sep";

interface StudioViewProps {
  project: Project;
  onExit: () => void;
  onMinimize: () => void;
}

const SHADING_LABEL: Record<ShadingMode, string> = {
  shaded: "Sombreado",
  wireframe: "Wireframe",
  solid: "Sólido",
};

const TOOL_LABEL: Record<ToolMode, string> = {
  select: "Selecionar",
  translate: "Mover",
  rotate: "Girar",
  scale: "Escalar",
};

export function StudioView({ project, onExit, onMinimize }: StudioViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<PixelEngine | null>(null);
  const [tree, setTree] = useState<TreeNode | null>(null);
  const [selection, setSelection] = useState<SelectionInfo | null>(null);
  const [stats, setStats] = useState<EngineStats | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [animations, setAnimations] = useState<AnimationInfo[]>([]);
  const [assets, setAssets] = useState<AssetFolder[]>([]);
  const [zoom, setZoom] = useState(100);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [tool, setTool] = useState<ToolMode>("select");
  const [space, setSpace] = useState<"world" | "local">("world");
  const [snap, setSnap] = useState(false);
  const [snapStep, setSnapStep] = useState(0.1);
  const [shading, setShading] = useState<ShadingMode>("shaded");
  const [cameraMode, setCameraMode] = useState<CameraMode>("perspective");
  const [gridVisible, setGridVisible] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("arquivos");
  const [panels, setPanels] = useState({ left: true, right: true, dock: true });
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["root", "ambiente"]));
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [projectMenu, setProjectMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [dialog, setDialog] = useState<"shortcuts" | "about" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rendererName, setRendererName] = useState("WebGL 2");
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const selHistory = useRef<string[]>([]);
  const selIndex = useRef(-1);
  const suppressHistory = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);
  const logSeq = useRef(0);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLogs([]);
    logSeq.current = 0;
    const engine = new PixelEngine(canvas, {
      onTreeChange: () => {
        setTree(engine.getTree());
        setAssets(engine.getAssets());
      },
      onSelectionChange: (next) => {
        setSelection(next);
        if (!suppressHistory.current && next) {
          if (selHistory.current[selIndex.current] !== next.id) {
            selHistory.current = selHistory.current.slice(0, selIndex.current + 1);
            selHistory.current.push(next.id);
            selIndex.current = selHistory.current.length - 1;
          }
          setCanBack(selIndex.current > 0);
          setCanForward(false);
        }
      },
      onTransform: (next) => setSelection(next),
      onStats: setStats,
      onLog: (entry) =>
        setLogs((current) => [...current.slice(-299), { ...entry, id: (logSeq.current += 1) }]),
      onZoom: setZoom,
      onHistory: (undo, redo) => {
        setCanUndo(undo);
        setCanRedo(redo);
      },
      onPlayingChange: (isPlaying, isPaused) => {
        setPlaying(isPlaying);
        setPaused(isPaused);
      },
      onAnimations: setAnimations,
    });
    engineRef.current = engine;
    engine.start();
    setTree(engine.getTree());
    setAssets(engine.getAssets());
    setAnimations(engine.getAnimations());
    setRendererName(engine.getRendererName());
    engine.select("luz");
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const engine = () => engineRef.current;

  const changeTool = (next: ToolMode) => {
    engine()?.setTool(next);
    setTool(next);
  };

  const changeShading = (next: ShadingMode) => {
    engine()?.setShading(next);
    setShading(next);
  };

  const changeCameraMode = (next: CameraMode) => {
    engine()?.setCameraMode(next);
    setCameraMode(next);
  };

  const toggleGrid = () => {
    const next = !gridVisible;
    engine()?.setGrid(next);
    setGridVisible(next);
  };

  const togglePanel = (panel: "left" | "right" | "dock") => {
    setPanels((current) => ({ ...current, [panel]: !current[panel] }));
  };

  const saveScene = () => {
    engine()?.log("Cena salva localmente", "info");
    notify("Cena salva");
  };

  const addObject = (kind: "cube" | "sphere" | "light" | "empty") => {
    engine()?.addObject(kind);
  };

  const transformSelection = (patch: TransformPatch) => {
    if (selection) engine()?.setTransform(selection.id, patch);
  };

  const goBack = () => {
    if (selIndex.current <= 0) return;
    selIndex.current -= 1;
    suppressHistory.current = true;
    engine()?.select(selHistory.current[selIndex.current]);
    suppressHistory.current = false;
    setCanBack(selIndex.current > 0);
    setCanForward(true);
  };

  const goForward = () => {
    if (selIndex.current >= selHistory.current.length - 1) return;
    selIndex.current += 1;
    suppressHistory.current = true;
    engine()?.select(selHistory.current[selIndex.current]);
    suppressHistory.current = false;
    setCanBack(true);
    setCanForward(selIndex.current < selHistory.current.length - 1);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "Escape") {
        setMenuOpen(null);
        setProjectMenu(false);
        setMoreMenu(false);
        setDialog(null);
        return;
      }
      const ctrl = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (ctrl && key === "z") {
        event.preventDefault();
        if (event.shiftKey) engine()?.redo();
        else engine()?.undo();
        return;
      }
      if (ctrl && key === "y") {
        event.preventDefault();
        engine()?.redo();
        return;
      }
      if (ctrl && key === "s") {
        event.preventDefault();
        saveScene();
        return;
      }
      if (ctrl && key === "d") {
        event.preventDefault();
        engine()?.duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        engine()?.deleteSelected();
        return;
      }
      if (key === "q") changeTool("select");
      if (key === "w") changeTool("translate");
      if (key === "e") changeTool("rotate");
      if (key === "r") changeTool("scale");
      if (key === "f") engine()?.resetCamera();
      if (event.key === " ") {
        event.preventDefault();
        const current = engine()?.getPlaying();
        if (current?.playing) engine()?.pause();
        else engine()?.play();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gridVisible, selection]);

  const menus: Array<{ id: string; label: string; items: MenuEntry[] }> = [
    {
      id: "arquivo",
      label: "Arquivo",
      items: [
        { label: "Salvar cena", shortcut: "Ctrl+S", action: saveScene },
        { label: "Fechar projeto", action: onExit },
      ],
    },
    {
      id: "editar",
      label: "Editar",
      items: [
        { label: "Desfazer", shortcut: "Ctrl+Z", action: () => engine()?.undo(), disabled: !canUndo },
        { label: "Refazer", shortcut: "Ctrl+Shift+Z", action: () => engine()?.redo(), disabled: !canRedo },
        "sep",
        { label: "Duplicar", shortcut: "Ctrl+D", action: () => engine()?.duplicateSelected() },
        { label: "Excluir", shortcut: "Del", action: () => engine()?.deleteSelected(), danger: true },
      ],
    },
    {
      id: "cena",
      label: "Cena",
      items: [
        { label: "Adicionar Cubo", action: () => addObject("cube") },
        { label: "Adicionar Esfera", action: () => addObject("sphere") },
        { label: "Adicionar Luz", action: () => addObject("light") },
        { label: "Adicionar Vazio", action: () => addObject("empty") },
        "sep",
        { label: gridVisible ? "Ocultar grade" : "Mostrar grade", action: toggleGrid },
      ],
    },
    {
      id: "projeto",
      label: "Projeto",
      items: [
        { label: "Selecionar Cena Principal", action: () => engine()?.select("root") },
        { label: "Selecionar Ambiente", action: () => engine()?.select("ambiente") },
        { label: "Selecionar Câmera", action: () => engine()?.select("camera") },
        "sep",
        {
          label: "Diagnóstico da cena",
          action: () => {
            setPanels((current) => ({ ...current, dock: true }));
            setDockTab("depurador");
          },
        },
      ],
    },
    {
      id: "depurar",
      label: "Depurar",
      items: [
        { label: "Executar cena", shortcut: "F5", action: () => engine()?.play() },
        { label: "Pausar", action: () => engine()?.pause(), disabled: !playing },
        { label: "Parar", action: () => engine()?.stop(), disabled: !playing },
        "sep",
        {
          label: "Abrir console",
          action: () => {
            setPanels((current) => ({ ...current, dock: true }));
            setDockTab("console");
          },
        },
      ],
    },
    {
      id: "ferramentas",
      label: "Ferramentas",
      items: [
        { label: "Selecionar", shortcut: "Q", action: () => changeTool("select") },
        { label: "Mover", shortcut: "W", action: () => changeTool("translate") },
        { label: "Girar", shortcut: "E", action: () => changeTool("rotate") },
        { label: "Escalar", shortcut: "R", action: () => changeTool("scale") },
        "sep",
        { label: "Wireframe", action: () => changeShading(shading === "wireframe" ? "shaded" : "wireframe") },
      ],
    },
    {
      id: "janela",
      label: "Janela",
      items: [
        { label: `${panels.left ? "Ocultar" : "Mostrar"} Cena`, action: () => togglePanel("left") },
        { label: `${panels.right ? "Ocultar" : "Mostrar"} Inspetor`, action: () => togglePanel("right") },
        { label: `${panels.dock ? "Ocultar" : "Mostrar"} painel inferior`, action: () => togglePanel("dock") },
        "sep",
        {
          label: "Console",
          action: () => {
            setPanels((current) => ({ ...current, dock: true }));
            setDockTab("console");
          },
        },
      ],
    },
    {
      id: "ajuda",
      label: "Ajuda",
      items: [
        { label: "Atalhos", action: () => setDialog("shortcuts") },
        { label: "Sobre o Pixel Studio", action: () => setDialog("about") },
      ],
    },
  ];

  const status = playing ? (paused ? "Pausado" : "Executando") : "Pronto";
  const tone = playing ? (paused ? "paused" : "playing") : "ready";

  const onAssetOpen = (item: AssetItem) => {
    if (item.nodeId) engine()?.select(item.nodeId);
    engine()?.log(`Abrindo ${item.name}`, "info");
  };

  return (
    <div className="studio">
      <header className="studio-menubar">
        <div className="studio-menubar__brand">
          <PixelMark size={28} />
        </div>
        <nav className="studio-menubar__menus" aria-label="Menu principal">
          {menus.map((menu) => (
            <div key={menu.id} className="studio-menu">
              <button
                type="button"
                className={`studio-menu__button${menuOpen === menu.id ? " is-open" : ""}`}
                onClick={() => setMenuOpen((current) => (current === menu.id ? null : menu.id))}
                onMouseEnter={() => menuOpen && setMenuOpen(menu.id)}
              >
                {menu.label}
              </button>
              {menuOpen === menu.id ? (
                <div className="menu-dropdown">
                  {menu.items.map((item, index) =>
                    item === "sep" ? (
                      <div key={`sep-${index}`} className="menu-dropdown__sep" />
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        className={`menu-dropdown__item${item.danger ? " is-danger" : ""}`}
                        disabled={item.disabled}
                        onClick={() => {
                          item.action();
                          setMenuOpen(null);
                        }}
                      >
                        <span>{item.label}</span>
                        {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                      </button>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          ))}
        </nav>

        <div className="studio-menubar__project">
          <button type="button" className="project-switch" onClick={() => setProjectMenu((value) => !value)}>
            <span>{project.name}</span>
            <IconChevronDown size={14} />
          </button>
          {projectMenu ? (
            <div className="menu-dropdown project-switch__menu">
              <div className="project-switch__info">
                <strong>{project.name}</strong>
                <span>{project.folder}</span>
              </div>
              <div className="menu-dropdown__sep" />
              <button type="button" className="menu-dropdown__item" onClick={onExit}>
                <span>Voltar ao Project Manager</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="studio-menubar__controls">
          <button type="button" className="icon-btn window-btn" onClick={onMinimize} aria-label="Minimizar" title="Minimizar">
            <IconMinimize size={17} />
          </button>
          <button
            type="button"
            className="icon-btn window-btn"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen?.().catch(() => undefined);
            }}
            aria-label="Tela cheia"
            title="Tela cheia"
          >
            <IconMaximize size={15} />
          </button>
          <button type="button" className="icon-btn window-btn" onClick={onExit} aria-label="Fechar projeto" title="Fechar projeto">
            <IconClose size={18} />
          </button>
        </div>
      </header>

      <div className="studio-toolbar">
        <div className="studio-toolbar__group">
          <button type="button" className="tool-btn" onClick={() => addObject("cube")} title="Adicionar cubo" aria-label="Adicionar cubo">
            <IconPlus size={18} />
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => engine()?.undo()}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
          >
            <IconUndo size={18} />
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => engine()?.redo()}
            disabled={!canRedo}
            title="Refazer (Ctrl+Shift+Z)"
            aria-label="Refazer"
          >
            <IconRedo size={18} />
          </button>
          <span className="toolbar-sep" />
          <button
            type="button"
            className={`tool-btn${tool === "select" ? " is-active" : ""}`}
            onClick={() => changeTool("select")}
            title="Selecionar (Q)"
            aria-label="Selecionar"
          >
            <IconCursor size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${tool === "translate" ? " is-active" : ""}`}
            onClick={() => changeTool("translate")}
            title="Mover (W)"
            aria-label="Mover"
          >
            <IconMove size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${tool === "rotate" ? " is-active" : ""}`}
            onClick={() => changeTool("rotate")}
            title="Girar (E)"
            aria-label="Girar"
          >
            <IconRotate size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${tool === "scale" ? " is-active" : ""}`}
            onClick={() => changeTool("scale")}
            title="Escalar (R)"
            aria-label="Escalar"
          >
            <IconScale size={18} />
          </button>
          <span className="toolbar-sep" />
          <button type="button" className="tool-btn" onClick={() => addObject("cube")} title="Adicionar cubo" aria-label="Adicionar cubo">
            <IconCube size={18} />
          </button>
          <button type="button" className="tool-btn" onClick={() => addObject("sphere")} title="Adicionar esfera" aria-label="Adicionar esfera">
            <IconSphere size={18} />
          </button>
          <button type="button" className="tool-btn" onClick={() => addObject("light")} title="Adicionar luz" aria-label="Adicionar luz">
            <IconSun size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${gridVisible ? " is-active" : ""}`}
            onClick={toggleGrid}
            title="Grade"
            aria-label="Grade"
          >
            <IconGrid size={18} />
          </button>
          <button type="button" className="tool-btn" onClick={() => engine()?.resetCamera()} title="Reposicionar câmera" aria-label="Reposicionar câmera">
            <IconRefresh size={18} />
          </button>
        </div>

        <div className="studio-toolbar__transport">
          <button
            type="button"
            className={`transport-btn transport-btn--play${playing && !paused ? " is-active" : ""}`}
            onClick={() => engine()?.play()}
            title="Executar (Espaço)"
            aria-label="Executar"
          >
            <IconPlay size={17} />
          </button>
          <button
            type="button"
            className={`transport-btn${paused ? " is-active" : ""}`}
            onClick={() => engine()?.pause()}
            disabled={!playing}
            title="Pausar"
            aria-label="Pausar"
          >
            <IconPause size={16} />
          </button>
          <button
            type="button"
            className="transport-btn"
            onClick={() => engine()?.stop()}
            disabled={!playing}
            title="Parar"
            aria-label="Parar"
          >
            <IconStop size={15} />
          </button>
          <div className="studio-menu">
            <button
              type="button"
              className="tool-btn"
              onClick={() => setMoreMenu((value) => !value)}
              title="Mais ações"
              aria-label="Mais ações"
            >
              <IconDots size={18} />
            </button>
            {moreMenu ? (
              <div className="menu-dropdown menu-dropdown--right">
                <button type="button" className="menu-dropdown__item" onClick={() => { engine()?.duplicateSelected(); setMoreMenu(false); }}>
                  <span>Duplicar seleção</span>
                </button>
                <button type="button" className="menu-dropdown__item is-danger" onClick={() => { engine()?.deleteSelected(); setMoreMenu(false); }}>
                  <span>Excluir seleção</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="studio-toolbar__group studio-toolbar__group--right">
          <button
            type="button"
            className="tool-btn"
            onClick={() => changeShading(shading === "wireframe" ? "shaded" : "wireframe")}
            title="Alternar wireframe"
            aria-label="Alternar wireframe"
          >
            <IconWireframe size={18} />
          </button>
          <button
            type="button"
            className="tool-btn"
            onClick={() => changeCameraMode(cameraMode === "perspective" ? "orthographic" : "perspective")}
            title={cameraMode === "perspective" ? "Câmera ortográfica" : "Câmera perspectiva"}
            aria-label="Modo de câmera"
          >
            <IconCamera size={18} />
          </button>
          <button type="button" className="tool-btn" onClick={saveScene} title="Salvar cena" aria-label="Salvar cena">
            <IconSave size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${panels.left ? " is-active" : ""}`}
            onClick={() => togglePanel("left")}
            title="Painel Cena"
            aria-label="Painel Cena"
          >
            <IconPanelLeft size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${panels.right ? " is-active" : ""}`}
            onClick={() => togglePanel("right")}
            title="Painel Inspetor"
            aria-label="Painel Inspetor"
          >
            <IconPanelRight size={18} />
          </button>
          <button
            type="button"
            className={`tool-btn${panels.dock ? " is-active" : ""}`}
            onClick={() => togglePanel("dock")}
            title="Painel inferior"
            aria-label="Painel inferior"
          >
            <IconPanelBottom size={18} />
          </button>
        </div>
      </div>

      <div
        className="studio__main"
        style={{
          gridTemplateColumns: `${panels.left ? 300 : 0}px minmax(0, 1fr) ${panels.right ? 300 : 0}px`,
        }}
      >
        {panels.left ? (
          <div className="studio__left">
            {tree ? (
              <HierarchyPanel
                tree={tree}
                selectedId={selection?.id ?? null}
                expanded={expanded}
                onToggleExpand={(id) =>
                  setExpanded((current) => {
                    const next = new Set(current);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                onSelect={(id) => engine()?.select(id)}
                onToggleVisible={(id, visible) => engine()?.setVisible(id, visible)}
                onClose={() => togglePanel("left")}
              />
            ) : null}
            <ManipulatePanel
              selection={selection}
              space={space}
              snap={snap}
              snapStep={snapStep}
              onSpace={(next) => {
                setSpace(next);
                engine()?.setSpace(next);
              }}
              onSnap={(enabled) => {
                setSnap(enabled);
                engine()?.setSnap(enabled, snapStep);
              }}
              onSnapStep={(step) => {
                setSnapStep(step);
                engine()?.setSnap(snap, step);
              }}
              onTransform={transformSelection}
              onClose={() => togglePanel("left")}
            />
          </div>
        ) : null}

        <div className="studio__center">
          <section className="viewport">
            <div className="viewport__tabs">
              <div className="viewport__tab is-active">
                <span className="viewport__tab-dot" />
                Cena Principal
              </div>
              <button type="button" className="viewport__tab-add" onClick={() => addObject("empty")} aria-label="Novo nó" title="Novo nó">
                <IconPlus size={14} />
              </button>
              <div className="viewport__tabs-right">
                <button type="button" className="icon-btn" onClick={onExit} aria-label="Fechar projeto" title="Fechar projeto">
                  <IconClose size={16} />
                </button>
              </div>
            </div>

            <div className="viewport__toolbar">
              <div className="viewport__selects">
                <select
                  value={cameraMode}
                  onChange={(event) => changeCameraMode(event.target.value as CameraMode)}
                  aria-label="Modo de câmera"
                >
                  <option value="perspective">Perspectiva</option>
                  <option value="orthographic">Ortográfica</option>
                </select>
                <select
                  value={shading}
                  onChange={(event) => changeShading(event.target.value as ShadingMode)}
                  aria-label="Sombreamento"
                >
                  <option value="shaded">Sombreado</option>
                  <option value="wireframe">Wireframe</option>
                  <option value="solid">Sólido</option>
                </select>
              </div>
              <div className="viewport__actions">
                <button
                  type="button"
                  className={`icon-btn${gridVisible ? " is-active" : ""}`}
                  onClick={toggleGrid}
                  aria-label="Grade"
                  title="Grade"
                >
                  <IconGrid size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => changeShading(shading === "wireframe" ? "shaded" : "wireframe")}
                  aria-label="Wireframe"
                  title="Wireframe"
                >
                  <IconLayers size={16} />
                </button>
                <button type="button" className="icon-btn" onClick={() => engine()?.resetCamera()} aria-label="Reposicionar câmera" title="Reposicionar câmera">
                  <IconRefresh size={16} />
                </button>
                <button type="button" className="zoom-btn" onClick={() => engine()?.resetCamera()} title="Redefinir zoom">
                  {zoom}%
                  <IconChevronDown size={13} />
                </button>
              </div>
            </div>

            <div className="viewport__canvas-wrap">
              <canvas ref={canvasRef} className="viewport__canvas" />
              <div className="viewport__hint">
                Arraste para orbitar · Scroll para zoom · Clique para selecionar
              </div>
              {playing ? (
                <div className="viewport__badge">
                  <span />
                  {paused ? "Pausado" : "Executando"}
                </div>
              ) : null}
              <div className="axis-gizmo" aria-hidden="true">
                <svg viewBox="0 0 76 76">
                  <g strokeWidth="1.6">
                    <line x1="38" y1="40" x2="38" y2="12" stroke="#4ade80" />
                    <line x1="38" y1="40" x2="66" y2="52" stroke="#f87171" />
                    <line x1="38" y1="40" x2="14" y2="56" stroke="#60a5fa" />
                  </g>
                  <circle cx="38" cy="40" r="2.4" fill="#cbd5e1" />
                  <text x="38" y="9" textAnchor="middle" fill="#4ade80" fontSize="9" fontWeight="600">Y</text>
                  <text x="69" y="60" textAnchor="middle" fill="#f87171" fontSize="9" fontWeight="600">X</text>
                  <text x="10" y="64" textAnchor="middle" fill="#60a5fa" fontSize="9" fontWeight="600">Z</text>
                </svg>
              </div>
            </div>
          </section>

          {panels.dock ? (
            <StudioDock
              tab={dockTab}
              onTab={setDockTab}
              onClose={() => togglePanel("dock")}
              assets={assets}
              logs={logs}
              animations={animations}
              selection={selection}
              stats={stats}
              playing={playing}
              paused={paused}
              debug={{
                tool: TOOL_LABEL[tool],
                shading: SHADING_LABEL[shading],
                camera: cameraMode === "perspective" ? "Perspectiva" : "Ortográfica",
                grid: gridVisible,
                zoom,
              }}
              onAssetOpen={onAssetOpen}
              onCommand={(command) => engine()?.runCommand(command)}
              onToggleAnimation={(id) => engine()?.toggleAnimation(id)}
              onPlay={() => engine()?.play()}
              onPause={() => engine()?.pause()}
              onStop={() => engine()?.stop()}
            />
          ) : null}
        </div>

        {panels.right ? (
          <div className="studio__right">
            <InspectorPanel
              selection={selection}
              canBack={canBack}
              canForward={canForward}
              onBack={goBack}
              onForward={goForward}
              onTransform={transformSelection}
              onLight={(patch) => engine()?.setLight(patch)}
              onEnvironment={(patch) => engine()?.setEnvironment(patch)}
              onMaterial={(color) => selection && engine()?.setMaterialColor(selection.id, color)}
              onFov={(fov) => engine()?.setFov(fov)}
              onVisible={(visible) => selection && engine()?.setVisible(selection.id, visible)}
              onClose={() => togglePanel("right")}
            />
            <PerformancePanel stats={stats} onClose={() => togglePanel("right")} />
          </div>
        ) : null}
      </div>

      <StudioStatusBar status={status} tone={tone} sceneName="Cena Principal" renderer={rendererName} />

      {menuOpen || projectMenu || moreMenu ? (
        <div
          className="menu-scrim"
          onClick={() => {
            setMenuOpen(null);
            setProjectMenu(false);
            setMoreMenu(false);
          }}
        />
      ) : null}

      {dialog ? (
        <div className="studio-dialog-scrim" onClick={() => setDialog(null)}>
          <div className="studio-dialog" onClick={(event) => event.stopPropagation()}>
            <header>
              <h2>{dialog === "shortcuts" ? "Atalhos do Studio" : "Sobre o Pixel Studio"}</h2>
              <button type="button" className="panel-close" onClick={() => setDialog(null)} aria-label="Fechar">
                <IconClose size={15} />
              </button>
            </header>
            {dialog === "shortcuts" ? (
              <div className="shortcut-list">
                {[
                  ["Q / W / E / R", "Selecionar, mover, girar e escalar"],
                  ["Ctrl + Z", "Desfazer"],
                  ["Ctrl + Shift + Z", "Refazer"],
                  ["Ctrl + D", "Duplicar seleção"],
                  ["Delete", "Excluir seleção"],
                  ["Espaço", "Executar ou pausar a cena"],
                  ["F", "Reposicionar a câmera"],
                  ["Ctrl + S", "Salvar a cena"],
                ].map(([keys, description]) => (
                  <div key={keys} className="shortcut-row">
                    <kbd>{keys}</kbd>
                    <span>{description}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="about-studio">
                <div className="about-studio__logo">
                  <PixelMark size={46} />
                </div>
                <h3>Pixel Studio</h3>
                <p>
                  Editor 3D cartoon do Pixel Engine. Núcleo próprio em Three.js com sombreamento cel, contornos,
                  hierarquia de cena, transformação com gizmo, inspetor, console e monitor de desempenho.
                </p>
                <div className="about-studio__meta">
                  <span>Versão 1.0.0</span>
                  <span>{rendererName}</span>
                  <span>Three.js r187</span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="studio-toast" role="status">
          <IconBolt size={15} />
          {toast}
        </div>
      ) : null}
    </div>
  );
}
