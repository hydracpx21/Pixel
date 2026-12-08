import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "../../data/projects";
import { createDefaultProject } from "../../engine/pro/defaultProject";
import { loadProjectData } from "../../engine/pro/persist";
import { GameEngine, type ToolMode } from "../../engine/pro/GameEngine";
import type {
  AnimationClip,
  AssetCollection,
  EditorSelection,
  LogEntry,
  PhysicsInfo,
  RenderSettings,
  SceneSettings,
  TreeNode,
} from "../../engine/pro/types";
import type { AssetFolderView, StatsView, StudioSelection, TreeViewNode } from "./viewTypes";
import { toTree } from "./viewTypes";
import { HierarchyPanel, InspectorPanel, ManipulatePanel, PerformancePanel, StudioStatusBar } from "./StudioPanels";
import { StudioDock, type DockTab } from "./StudioDock";
import type { TransformPatch } from "./TransformFields";
import { PixelMark } from "../icons";
import { TouchModeButton } from "../TouchModeButton";
import {
  IconBolt,
  IconCamera,
  IconChevronDown,
  IconClose,
  IconCube,
  IconCursor,
  IconDots,
  IconGrid,
  IconLayers,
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
  IconWireframe,
} from "../icons";

type MenuEntry =
  | { label: string; shortcut?: string; action: () => void; disabled?: boolean; danger?: boolean }
  | "sep";

const ADD_ITEMS: Array<{ primitive: Parameters<GameEngine["addPrimitive"]>[0]; label: string }> = [
  { primitive: "box", label: "Cubo" },
  { primitive: "sphere", label: "Esfera" },
  { primitive: "plane", label: "Plano" },
  { primitive: "cylinder", label: "Cilindro" },
  { primitive: "cone", label: "Cone" },
  { primitive: "torus", label: "Toro" },
  { primitive: "capsule", label: "Cápsula" },
  { primitive: "octahedron", label: "Octaedro" },
];

function toFolders(assets: AssetCollection): AssetFolderView[] {
  return [
    {
      id: "textures",
      name: "Texturas",
      items: assets.textures.map((texture) => ({
        id: texture.id,
        name: texture.name,
        folder: "textures",
        preview: texture.dataUrl,
        meta: `${texture.width}×${texture.height}`,
      })),
    },
    {
      id: "materials",
      name: "Materiais",
      items: assets.materials.map((material) => ({
        id: material.id,
        name: material.name,
        folder: "materials",
        meta: material.kind,
      })),
    },
    {
      id: "shaders",
      name: "Shaders",
      items: assets.shaders.map((shader) => ({
        id: shader.id,
        name: shader.name,
        folder: "shaders",
        meta: shader.compileError ? "erro" : "compilado",
      })),
    },
    {
      id: "models",
      name: "Modelos",
      items: assets.models.map((model) => ({ id: model.id, name: model.name, folder: "models", meta: model.fileName })),
    },
    {
      id: "scripts",
      name: "Scripts",
      items: assets.scripts.map((script) => ({
        id: script.id,
        name: script.name,
        folder: "scripts",
        meta: script.compileError ? "erro" : "ok",
      })),
    },
    {
      id: "audio",
      name: "Áudio",
      items: assets.audio.map((audio) => ({ id: audio.id, name: audio.name, folder: "audio", meta: audio.fileName })),
    },
  ];
}

function flatten(nodes: TreeViewNode[]): TreeViewNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

function findNode(nodes: TreeNode[], predicate: (node: TreeNode) => boolean): TreeNode | null {
  for (const node of nodes) {
    if (predicate(node)) return node;
    const child = findNode(node.children, predicate);
    if (child) return child;
  }
  return null;
}

interface StudioViewProps {
  project: Project;
  onExit: () => void;
}

export function StudioView({ project, onExit }: StudioViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [tree, setTree] = useState<TreeViewNode | null>(null);
  const [selection, setSelection] = useState<StudioSelection | null>(null);
  const [assets, setAssets] = useState<AssetFolderView[]>([]);
  const [clips, setClips] = useState<AnimationClip[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [physics, setPhysics] = useState<PhysicsInfo | null>(null);
  const [sceneSettings, setSceneSettings] = useState<SceneSettings | null>(null);
  const [renderSettings, setRenderSettings] = useState<RenderSettings | null>(null);
  const [projectName, setProjectName] = useState(project.name);
  const [rendererName, setRendererName] = useState("WebGL 2");

  const [tool, setTool] = useState<ToolMode>("select");
  const [space, setSpace] = useState<"world" | "local">("world");
  const [snap, setSnap] = useState(false);
  const [snapStep, setSnapStep] = useState(0.1);
  const [wireframe, setWireframe] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [lastNodeId, setLastNodeId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>("arquivos");
  const isCompactViewport = () => window.matchMedia("(max-width: 820px)").matches;
  const [compact, setCompact] = useState(isCompactViewport);
  const [panels, setPanels] = useState(() => {
    const compactViewport = isCompactViewport();
    return { left: !compactViewport, right: !compactViewport, dock: !compactViewport };
  });
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["root"]));
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [projectMenu, setProjectMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [dialog, setDialog] = useState<"shortcuts" | "about" | "settings" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const selHistory = useRef<string[]>([]);
  const selIndex = useRef(-1);
  const suppressHistory = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  const refresh = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const treeData = engine.getTree();
    setTree(treeData.length ? toTree(treeData[0]) : null);
    setAssets(toFolders(engine.getAssets()));
    setClips(engine.getClips());
    setLogs(engine.getLogs());
    setPhysics(engine.getPhysicsInfo());
    setSceneSettings(engine.getSceneSettings());
    setRenderSettings(engine.getRenderSettings());
    setProjectName(engine.getProjectName());
    const history = engine.getHistoryState();
    setCanUndo(history.canUndo);
    setCanRedo(history.canRedo);
  }, []);

  const applySelection = useCallback((next: EditorSelection | null) => {
    if (!next) {
      setSelection(null);
      return;
    }
    if (next.kind === "asset") {
      const engine = engineRef.current;
      const asset = engine?.getAsset<{ name?: string }>(next.assetKind, next.assetId);
      setSelection({ kind: "asset", id: next.assetId, assetKind: next.assetKind, name: asset?.name ?? next.assetId });
      return;
    }
    const node = next.node;
    setSelection({
      kind: "node",
      id: node.id,
      name: node.name,
      type: node.type,
      visible: node.visible,
      position: node.transform.position,
      rotation: node.transform.rotation,
      scale: node.transform.scale,
      node,
      workspace: next.workspace,
    });
    setLastNodeId(node.id);
    if (!suppressHistory.current) {
      if (selHistory.current[selIndex.current] !== node.id) {
        selHistory.current = selHistory.current.slice(0, selIndex.current + 1);
        selHistory.current.push(node.id);
        selIndex.current = selHistory.current.length - 1;
      }
      setCanBack(selIndex.current > 0);
      setCanForward(false);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let engine: GameEngine | null = null;

    const boot = async () => {
      const saved = await loadProjectData(project.id);
      if (cancelled) return;
      const data = saved ?? createDefaultProject();
      if (!saved) data.name = project.name;
      engine = new GameEngine(
        canvas,
        {
          onReady: () => {
            if (cancelled || !engine) return;
            setReady(true);
            setRendererName(engine.getRendererName());
            refresh();
            const root = engine.getTree()[0];
            if (root) setExpanded(new Set([root.id]));
            const light = findNode(engine.getTree(), (node) => node.type === "light");
            if (light) engine.selectNode(light.id);
          },
          onTree: () => refresh(),
          onSelection: applySelection,
          onAssets: () => refresh(),
          onStats: (next) =>
            setStats({
              fps: next.fps,
              cpuMs: next.cpu,
              gpuMs: 0,
              triangles: next.triangles,
              drawCalls: next.calls,
              memoryUsed: next.geometries,
              memoryTotal: next.textures,
              nodes: next.nodes,
            }),
          onLog: (entry) => setLogs((current) => [...current.slice(-299), entry]),
          onLogsCleared: () => setLogs([]),
          onPlay: (isPlaying) => {
            setPlaying(isPlaying);
            setPaused(engine?.isPaused() ?? false);
            refresh();
          },
          onTransform: () => applySelection(engine?.getSelection() ?? null),
          onClips: setClips,
          onPhysics: setPhysics,
          onSceneSettings: setSceneSettings,
          onRenderSettings: setRenderSettings,
          onZoom: () => undefined,
        },
        data,
        project.id,
      );
      engineRef.current = engine;
      if (!cancelled) refresh();
    };
    void boot();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [applySelection, project.name, refresh]);

  const engine = () => engineRef.current;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(null);
        setProjectMenu(false);
        setMoreMenu(false);
        setDialog(null);
      }
      if (event.key === "F5") {
        event.preventDefault();
        engine()?.play();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const changeTool = (next: ToolMode) => {
    engine()?.setTool(next);
    setTool(next);
  };

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const apply = () => {
      setCompact(query.matches);
      setPanels({ left: !query.matches, right: !query.matches, dock: !query.matches });
    };
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  const togglePanel = (panel: "left" | "right" | "dock") => {
    setPanels((current) => {
      const open = !current[panel];
      if (compact) return { left: false, right: false, dock: false, [panel]: open };
      return { ...current, [panel]: open };
    });
  };

  const toggleGrid = () => {
    const next = !(sceneSettings?.gridVisible ?? false);
    engine()?.setSceneSettings({ gridVisible: next });
    setSceneSettings((current) => (current ? { ...current, gridVisible: next } : current));
  };

  const toggleWireframe = () => {
    const next = !wireframe;
    engine()?.setWireframeOverlay(next);
    setWireframe(next);
    notify(next ? "Wireframe ativado" : "Wireframe desativado");
  };

  const toggleCameraPreview = () => {
    const next = !(sceneSettings?.cameraPreview ?? false);
    engine()?.setSceneSettings({ cameraPreview: next });
    setSceneSettings((current) => (current ? { ...current, cameraPreview: next } : current));
  };

  const transformSelection = (patch: TransformPatch) => {
    if (selection?.kind === "node") engine()?.updateTransform(selection.id, patch);
  };

  const goBack = () => {
    if (selIndex.current <= 0) return;
    selIndex.current -= 1;
    suppressHistory.current = true;
    engine()?.selectNode(selHistory.current[selIndex.current]);
    suppressHistory.current = false;
    setCanBack(selIndex.current > 0);
    setCanForward(true);
  };

  const goForward = () => {
    if (selIndex.current >= selHistory.current.length - 1) return;
    selIndex.current += 1;
    suppressHistory.current = true;
    engine()?.selectNode(selHistory.current[selIndex.current]);
    suppressHistory.current = false;
    setCanBack(true);
    setCanForward(selIndex.current < selHistory.current.length - 1);
  };

  const addMesh = (primitive: Parameters<GameEngine["addPrimitive"]>[0]) => {
    engine()?.addPrimitive(primitive);
    requestAnimationFrame(refresh);
  };

  const addFromPanel = (kind: "group" | "mesh" | "light" | "camera" | "sprite" | "particles" | "audio") => {
    if (!engine()) return;
    if (kind === "group") engine()!.addGroup();
    else if (kind === "mesh") engine()!.addPrimitive("box");
    else if (kind === "light") engine()!.addLight("directional");
    else if (kind === "camera") engine()!.addCamera();
    else if (kind === "sprite") engine()!.addSprite();
    else if (kind === "particles") engine()!.addParticles();
    else engine()!.addAudioNode();
    requestAnimationFrame(refresh);
  };

  const saveProject = () => {
    void engine()?.save();
    notify("Projeto salvo");
  };

  const importProject = (file: File) => {
    void engine()?.importProject(file).then(() => refresh());
  };

  const workspace = engine()?.getWorkspace() ?? "3d";
  const cameras = tree ? flatten([tree]).filter((node) => node.type === "camera") : [];

  const menus: Array<{ id: string; label: string; items: MenuEntry[] }> = [
    {
      id: "arquivo",
      label: "Arquivo",
      items: [
        { label: "Salvar projeto", shortcut: "Ctrl+S", action: saveProject },
        { label: "Exportar projeto JSON", action: () => engine()?.exportProject() },
        { label: "Importar projeto JSON", action: () => importRef.current?.click() },
        "sep",
        { label: "Voltar ao Project Manager", action: onExit },
      ],
    },
    {
      id: "editar",
      label: "Editar",
      items: [
        { label: "Desfazer", shortcut: "Ctrl+Z", action: () => engine()?.undo(), disabled: !canUndo },
        { label: "Refazer", shortcut: "Ctrl+Shift+Z", action: () => engine()?.redo(), disabled: !canRedo },
        "sep",
        { label: "Duplicar", shortcut: "Ctrl+D", action: () => engine()?.duplicateSelectedNode() },
        { label: "Excluir", shortcut: "Del", action: () => engine()?.deleteSelectedNode(), danger: true },
      ],
    },
    {
      id: "cena",
      label: "Cena",
      items: [
        ...ADD_ITEMS.map((item) => ({ label: `Adicionar ${item.label}`, action: () => addMesh(item.primitive) })),
        "sep",
        { label: "Adicionar Grupo", action: () => addFromPanel("group") },
        { label: "Adicionar Luz Direcional", action: () => engine()?.addLight("directional") },
        { label: "Adicionar Luz Pontual", action: () => engine()?.addLight("point") },
        { label: "Adicionar Holofote", action: () => engine()?.addLight("spot") },
        { label: "Adicionar Câmera", action: () => engine()?.addCamera() },
        { label: "Adicionar Partículas", action: () => engine()?.addParticles() },
        { label: "Adicionar Áudio", action: () => engine()?.addAudioNode() },
        ...(workspace === "2d" ? [{ label: "Adicionar Sprite", action: () => engine()?.addSprite() }] : []),
        "sep",
        { label: sceneSettings?.gridVisible ? "Ocultar grade" : "Mostrar grade", action: toggleGrid },
      ],
    },
    {
      id: "projeto",
      label: "Projeto",
      items: [
        { label: "Configurações do projeto", action: () => setDialog("settings") },
        "sep",
        { label: "Mundo 3D", action: () => { engine()?.setWorkspace("3d"); refresh(); } },
        { label: "Mundo 2D", action: () => { engine()?.setWorkspace("2d"); refresh(); } },
      ],
    },
    {
      id: "executar",
      label: "Executar",
      items: [
        { label: "Executar cena", shortcut: "F5", action: () => engine()?.play() },
        { label: "Pausar", action: () => engine()?.togglePause(), disabled: !playing },
        { label: "Parar", action: () => engine()?.stop(), disabled: !playing },
        "sep",
        { label: "Abrir console", action: () => { setPanels((current) => ({ ...current, dock: true })); setDockTab("console"); } },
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

  return (
    <div className={`studio${compact ? " studio--compact" : ""}`}>
      <input ref={importRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; if (file) importProject(file); event.target.value = ""; }} />
      <header className="studio-menubar">
        <div className="studio-menubar__brand"><PixelMark size={28} /></div>
        <nav className="studio-menubar__menus" aria-label="Menu principal">
          {menus.map((menu) => (
            <div key={menu.id} className="studio-menu">
              <button type="button" className={`studio-menu__button${menuOpen === menu.id ? " is-open" : ""}`} onClick={() => setMenuOpen((current) => (current === menu.id ? null : menu.id))} onMouseEnter={() => menuOpen && setMenuOpen(menu.id)}>
                {menu.label}
              </button>
              {menuOpen === menu.id ? (
                <div className="menu-dropdown">
                  {menu.items.map((item, index) => item === "sep" ? <div key={`sep-${index}`} className="menu-dropdown__sep" /> : (
                    <button key={item.label} type="button" className={`menu-dropdown__item${item.danger ? " is-danger" : ""}`} disabled={item.disabled} onClick={() => { item.action(); setMenuOpen(null); }}>
                      <span>{item.label}</span>{item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </nav>
        <div className="studio-menubar__project">
          <button type="button" className="project-switch" onClick={() => setProjectMenu((value) => !value)}>
            <span>{projectName}</span><IconChevronDown size={14} />
          </button>
          {projectMenu ? (
            <div className="menu-dropdown project-switch__menu">
              <div className="project-switch__info"><strong>{projectName}</strong><span>{project.folder}</span></div>
              <div className="menu-dropdown__sep" />
              <button type="button" className="menu-dropdown__item" onClick={() => { setDialog("settings"); setProjectMenu(false); }}><span>Configurações do projeto</span></button>
              <button type="button" className="menu-dropdown__item" onClick={onExit}><span>Voltar ao Project Manager</span></button>
            </div>
          ) : null}
        </div>
        <div className="studio-menubar__controls">
          <TouchModeButton className="window-btn" />
          <button type="button" className="icon-btn window-btn" onClick={onExit} aria-label="Fechar projeto" title="Fechar projeto"><IconClose size={18} /></button>
        </div>
      </header>

      <div className="studio-toolbar">
        <div className="studio-toolbar__group">
          <button type="button" className="tool-btn toolbar-add" onClick={() => addMesh("box")} title="Adicionar cubo" aria-label="Adicionar cubo"><IconPlus size={18} /></button>
          <button type="button" className="tool-btn toolbar-history" onClick={() => { engine()?.undo(); refresh(); }} disabled={!canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer"><IconUndo size={18} /></button>
          <button type="button" className="tool-btn toolbar-history" onClick={() => { engine()?.redo(); refresh(); }} disabled={!canRedo} title="Refazer (Ctrl+Shift+Z)" aria-label="Refazer"><IconRedo size={18} /></button>
          <span className="toolbar-sep" />
          <button type="button" className={`tool-btn toolbar-transform${tool === "select" ? " is-active" : ""}`} onClick={() => changeTool("select")} title="Selecionar (Q)" aria-label="Selecionar"><IconCursor size={18} /></button>
          <button type="button" className={`tool-btn toolbar-transform${tool === "translate" ? " is-active" : ""}`} onClick={() => changeTool("translate")} title="Mover (W)" aria-label="Mover"><IconMove size={18} /></button>
          <button type="button" className={`tool-btn toolbar-transform${tool === "rotate" ? " is-active" : ""}`} onClick={() => changeTool("rotate")} title="Girar (E)" aria-label="Girar"><IconRotate size={18} /></button>
          <button type="button" className={`tool-btn toolbar-transform${tool === "scale" ? " is-active" : ""}`} onClick={() => changeTool("scale")} title="Escalar (R)" aria-label="Escalar"><IconScale size={18} /></button>
          <span className="toolbar-sep" />
          <button type="button" className="tool-btn toolbar-extra" onClick={() => addMesh("box")} title="Adicionar cubo" aria-label="Adicionar cubo"><IconCube size={18} /></button>
          <button type="button" className="tool-btn toolbar-extra" onClick={() => addMesh("sphere")} title="Adicionar esfera" aria-label="Adicionar esfera"><IconSphere size={18} /></button>
          <button type="button" className="tool-btn toolbar-extra" onClick={() => engine()?.addLight("directional")} title="Adicionar luz" aria-label="Adicionar luz"><IconSun size={18} /></button>
          <button type="button" className={`tool-btn toolbar-extra${sceneSettings?.gridVisible ? " is-active" : ""}`} onClick={toggleGrid} title="Grade" aria-label="Grade"><IconGrid size={18} /></button>
          <button type="button" className="tool-btn toolbar-extra" onClick={() => engine()?.frameSelected()} title="Focar seleção (F)" aria-label="Focar seleção"><IconRefresh size={18} /></button>
        </div>
        <div className="studio-toolbar__transport">
          <button type="button" className={`transport-btn transport-btn--play${playing && !paused ? " is-active" : ""}`} onClick={() => engine()?.play()} title="Executar (Espaço)" aria-label="Executar"><IconPlay size={17} /></button>
          <button type="button" className={`transport-btn${paused ? " is-active" : ""}`} onClick={() => { engine()?.togglePause(); refresh(); }} disabled={!playing} title="Pausar" aria-label="Pausar"><IconPause size={16} /></button>
          <button type="button" className="transport-btn" onClick={() => { engine()?.stop(); refresh(); }} disabled={!playing} title="Parar" aria-label="Parar"><IconStop size={15} /></button>
          <div className="studio-menu">
            <button type="button" className="tool-btn" onClick={() => setMoreMenu((value) => !value)} title="Mais ações" aria-label="Mais ações"><IconDots size={18} /></button>
            {moreMenu ? (
              <div className="menu-dropdown menu-dropdown--right">
                <button type="button" className="menu-dropdown__item" onClick={() => { engine()?.duplicateSelectedNode(); setMoreMenu(false); refresh(); }}><span>Duplicar seleção</span></button>
                <button type="button" className="menu-dropdown__item is-danger" onClick={() => { engine()?.deleteSelectedNode(); setMoreMenu(false); refresh(); }}><span>Excluir seleção</span></button>
              </div>
            ) : null}
          </div>
        </div>
        <div className="studio-toolbar__group studio-toolbar__group--right">
          <button type="button" className={`tool-btn toolbar-extra-right${wireframe ? " is-active" : ""}`} onClick={toggleWireframe} title="Wireframe" aria-label="Wireframe"><IconWireframe size={18} /></button>
          <button type="button" className={`tool-btn toolbar-extra-right${sceneSettings?.cameraPreview ? " is-active" : ""}`} onClick={toggleCameraPreview} title="Prévia da câmera ativa" aria-label="Prévia da câmera ativa"><IconCamera size={18} /></button>
          <button type="button" className="tool-btn toolbar-extra-right" onClick={saveProject} title="Salvar projeto" aria-label="Salvar projeto"><IconSave size={18} /></button>
          <button type="button" className={`tool-btn panel-toggle${panels.left ? " is-active" : ""}`} onClick={() => togglePanel("left")} title="Painel Cena" aria-label="Painel Cena"><IconPanelLeft size={18} /></button>
          <button type="button" className={`tool-btn panel-toggle${panels.right ? " is-active" : ""}`} onClick={() => togglePanel("right")} title="Painel Inspetor" aria-label="Painel Inspetor"><IconPanelRight size={18} /></button>
          <button type="button" className={`tool-btn panel-toggle${panels.dock ? " is-active" : ""}`} onClick={() => togglePanel("dock")} title="Painel inferior" aria-label="Painel inferior"><IconPanelBottom size={18} /></button>
        </div>
      </div>

      {compact && (panels.left || panels.right || panels.dock) ? (
        <div className="studio-mobile-scrim" onClick={() => setPanels({ left: false, right: false, dock: false })} />
      ) : null}

      <div className="studio__main" style={{ gridTemplateColumns: compact ? "minmax(0, 1fr)" : `${panels.left ? 300 : 0}px minmax(0, 1fr) ${panels.right ? 300 : 0}px` }}>
        {panels.left ? (
          <div className="studio__left">
            {tree ? (
              <HierarchyPanel
                tree={tree}
                selectedId={selection?.kind === "node" ? selection.id : null}
                expanded={expanded}
                onToggleExpand={(id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; })}
                onSelect={(id) => engine()?.selectNode(id)}
                onToggleVisible={(id, visible) => engine()?.setNodeVisible(id, visible)}
                onClose={() => togglePanel("left")}
                onAdd={addFromPanel}
                workspace={workspace}
              />
            ) : null}
            <ManipulatePanel
              selection={selection?.kind === "node" ? selection : null}
              space={space}
              snap={snap}
              snapStep={snapStep}
              onSpace={(next) => { setSpace(next); engine()?.setSpace(next); }}
              onSnap={(enabled) => { setSnap(enabled); engine()?.setSnap(enabled, snapStep); }}
              onSnapStep={(step) => { setSnapStep(step); engine()?.setSnap(snap, step); }}
              onTransform={transformSelection}
              onClose={() => togglePanel("left")}
              workspace={workspace}
            />
          </div>
        ) : null}

        <div className="studio__center">
          <section className="viewport">
            <div className="viewport__tabs">
              {(engine()?.getScenes() ?? []).map((scene) => (
                <button key={scene.id} type="button" className={`viewport__tab${scene.workspace === workspace ? " is-active" : ""}`} onClick={() => { engine()?.setWorkspace(scene.workspace); refresh(); }}>
                  <span className="viewport__tab-dot" />{scene.name}
                </button>
              ))}
              <button type="button" className="viewport__tab-add" onClick={() => addFromPanel("group")} aria-label="Novo nó" title="Novo nó"><IconPlus size={14} /></button>
              <div className="viewport__tabs-right">
                <span className="viewport__badge-badge">{ready ? "Engine ativa" : "Inicializando..."}</span>
                <button type="button" className="icon-btn" onClick={onExit} aria-label="Fechar projeto" title="Fechar projeto"><IconClose size={16} /></button>
              </div>
            </div>
            <div className="viewport__toolbar">
              <div className="viewport__selects">
                <select value={engine()?.getActiveCameraId() ?? ""} onChange={(event) => { engine()?.setActiveCamera(event.target.value || null); refresh(); }} aria-label="Câmera ativa">
                  <option value="">Nenhuma câmera ativa</option>
                  {cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}
                </select>
                <select value={sceneSettings?.cameraPreview ? "preview" : "editor"} onChange={(event) => { const preview = event.target.value === "preview"; if (preview !== sceneSettings?.cameraPreview) toggleCameraPreview(); }} aria-label="Visão do viewport">
                  <option value="editor">Câmera do editor</option>
                  <option value="preview">Câmera do jogo</option>
                </select>
              </div>
              <div className="viewport__actions">
                <button type="button" className={`icon-btn${sceneSettings?.gridVisible ? " is-active" : ""}`} onClick={toggleGrid} aria-label="Grade" title="Grade"><IconGrid size={16} /></button>
                <button type="button" className={`icon-btn${wireframe ? " is-active" : ""}`} onClick={toggleWireframe} aria-label="Wireframe" title="Wireframe"><IconLayers size={16} /></button>
                <button type="button" className="icon-btn" onClick={() => engine()?.resetView()} aria-label="Reposicionar câmera" title="Reposicionar câmera"><IconRefresh size={16} /></button>
              </div>
            </div>
            <div className="viewport__canvas-wrap">
              <canvas ref={canvasRef} className="viewport__canvas" />
              <div className="viewport__hint">
                <span className="viewport__hint-desktop">
                  {workspace === "2d" ? "Arraste para mover · Scroll para zoom · Clique para selecionar" : "Arraste para orbitar · Scroll para zoom · Clique para selecionar"}
                </span>
                <span className="viewport__hint-touch">
                  {workspace === "2d" ? "1 dedo: mover · 2 dedos: zoom · toque: selecionar" : "1 dedo: orbitar · 2 dedos: zoom/mover · toque: selecionar"}
                </span>
              </div>
              {playing ? <div className="viewport__badge"><span />{paused ? "Pausado" : "Executando"}</div> : null}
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
              engine={engine()}
              assets={assets}
              logs={logs}
              animations={clips}
              selection={selection}
              stats={stats}
              playing={playing}
              paused={paused}
              physics={physics}
              sceneSettings={sceneSettings}
              onRefresh={refresh}
              onNotify={notify}
            />
          ) : null}
        </div>

        {panels.right ? (
          <div className="studio__right">
            <InspectorPanel
              selection={selection}
              engine={engine()}
              lastNodeId={lastNodeId}
              canBack={canBack}
              canForward={canForward}
              onBack={goBack}
              onForward={goForward}
              onTransform={transformSelection}
              onRefresh={refresh}
              onClose={() => togglePanel("right")}
              onOpenSettings={() => setDialog("settings")}
            />
            <PerformancePanel stats={stats} onClose={() => togglePanel("right")} />
          </div>
        ) : null}
      </div>

      <StudioStatusBar status={status} tone={tone} sceneName={tree?.name ?? projectName} workspace={workspace} renderer={rendererName} />

      {menuOpen || projectMenu || moreMenu ? <div className="menu-scrim" onClick={() => { setMenuOpen(null); setProjectMenu(false); setMoreMenu(false); }} /> : null}

      {dialog ? (
        <div className="studio-dialog-scrim" onClick={() => setDialog(null)}>
          <div className={`studio-dialog${dialog === "settings" ? " studio-dialog--wide" : ""}`} onClick={(event) => event.stopPropagation()}>
            <header>
              <h2>{dialog === "shortcuts" ? "Atalhos do Studio" : dialog === "about" ? "Sobre o Pixel Studio" : "Configurações do Projeto"}</h2>
              <button type="button" className="panel-close" onClick={() => setDialog(null)} aria-label="Fechar"><IconClose size={15} /></button>
            </header>
            {dialog === "shortcuts" ? (
              <div className="shortcut-list">
                {[
                  ["Q / W / E / R", "Selecionar, mover, girar e escalar"],
                  ["Ctrl + Z", "Desfazer"],
                  ["Ctrl + Shift + Z", "Refazer"],
                  ["Ctrl + D", "Duplicar seleção"],
                  ["Delete", "Excluir seleção"],
                  ["Espaço", "Executar ou pausar"],
                  ["F", "Focar seleção"],
                  ["F5", "Executar cena"],
                  ["Ctrl + S", "Salvar projeto"],
                ].map(([keys, description]) => <div key={keys} className="shortcut-row"><kbd>{keys}</kbd><span>{description}</span></div>)}
              </div>
            ) : dialog === "about" ? (
              <div className="about-studio">
                <div className="about-studio__logo"><PixelMark size={46} /></div>
                <h3>Pixel Studio</h3>
                <p>Engine 2D e 3D com cenas reais, grafo de nós, PBR/Toon/Unlit/Shader, texturas, luzes e sombras, física cannon-es/planck, animação por keyframes, câmeras, scripts e biblioteca única de recursos.</p>
                <div className="about-studio__meta"><span>Versão 1.0.0</span><span>{rendererName}</span><span>Three.js r187</span></div>
              </div>
            ) : (
              <SettingsDialog engine={engine()} scene={sceneSettings} render={renderSettings} onRefresh={refresh} />
            )}
          </div>
        </div>
      ) : null}

      {toast ? <div className="studio-toast" role="status"><IconBolt size={15} />{toast}</div> : null}
    </div>
  );
}

function SettingsDialog({ engine, scene, render, onRefresh }: { engine: GameEngine | null; scene: SceneSettings | null; render: RenderSettings | null; onRefresh: () => void }) {
  if (!engine || !scene || !render) return <p className="panel-empty">Carregando...</p>;
  const setScene = (patch: Partial<SceneSettings>) => { engine.setSceneSettings(patch); onRefresh(); };
  const setRender = (patch: Partial<RenderSettings>) => { engine.setRenderSettings(patch); onRefresh(); };
  return (
    <div className="settings-grid">
      <section>
        <h3>Renderização</h3>
        <div className="prop-row"><span>Tonemapping</span><select className="prop-select" value={render.toneMapping} onChange={(event) => setRender({ toneMapping: event.target.value as RenderSettings["toneMapping"] })}>
          <option value="none">Nenhum</option><option value="reinhard">Reinhard</option><option value="aces">ACES</option><option value="neutral">Neutral</option>
        </select></div>
        <div className="prop-row"><span>Exposição</span><input type="number" className="plain-number" step={0.05} value={render.exposure} onChange={(event) => setRender({ exposure: Number(event.target.value) })} /></div>
        <div className="prop-row"><span>Sombras</span><select className="prop-select" value={render.shadowType} onChange={(event) => setRender({ shadowType: event.target.value as RenderSettings["shadowType"] })}>
          <option value="basic">Basic</option><option value="pcf">PCF</option><option value="vsm">VSM</option>
        </select></div>
        <div className="prop-row"><span>Pixel ratio</span><input type="number" className="plain-number" min={0.5} max={3} step={0.25} value={render.pixelRatio} onChange={(event) => setRender({ pixelRatio: Math.min(3, Math.max(0.5, Number(event.target.value))) })} /></div>
      </section>
      <section>
        <h3>Cena</h3>
        <div className="prop-row"><span>Fundo</span><div className="color-field"><input type="color" value={scene.background} onChange={(event) => setScene({ background: event.target.value })} /><code>{scene.background.toUpperCase()}</code></div></div>
        <div className="prop-row"><span>Luz ambiente</span><div className="color-field"><input type="color" value={scene.ambientColor} onChange={(event) => setScene({ ambientColor: event.target.value })} /><input type="number" className="plain-number" step={0.05} value={scene.ambientIntensity} onChange={(event) => setScene({ ambientIntensity: Number(event.target.value) })} /></div></div>
        <div className="prop-row"><span>Névoa</span><button type="button" role="switch" aria-checked={scene.fogEnabled} className={`toggle toggle--sm${scene.fogEnabled ? " is-on" : ""}`} onClick={() => setScene({ fogEnabled: !scene.fogEnabled })}><span className="toggle__thumb" /></button></div>
        {scene.fogEnabled ? <>
          <div className="prop-row"><span>Cor da névoa</span><div className="color-field"><input type="color" value={scene.fogColor} onChange={(event) => setScene({ fogColor: event.target.value })} /><code>{scene.fogColor.toUpperCase()}</code></div></div>
          <div className="prop-row"><span>Início / fim</span><div className="inline-actions"><input type="number" className="plain-number" value={scene.fogNear} onChange={(event) => setScene({ fogNear: Number(event.target.value) })} /><input type="number" className="plain-number" value={scene.fogFar} onChange={(event) => setScene({ fogFar: Number(event.target.value) })} /></div></div>
        </> : null}
        <div className="prop-row"><span>Grade</span><button type="button" role="switch" aria-checked={scene.gridVisible} className={`toggle toggle--sm${scene.gridVisible ? " is-on" : ""}`} onClick={() => setScene({ gridVisible: !scene.gridVisible })}><span className="toggle__thumb" /></button></div>
        <div className="prop-row"><span>Tamanho / divisões</span><div className="inline-actions"><input type="number" className="plain-number" value={scene.gridSize} onChange={(event) => setScene({ gridSize: Number(event.target.value) })} /><input type="number" className="plain-number" value={scene.gridDivisions} onChange={(event) => setScene({ gridDivisions: Number(event.target.value) })} /></div></div>
      </section>
      <section>
        <h3>Física</h3>
        <div className="prop-row"><span>Ativa</span><button type="button" role="switch" aria-checked={scene.physicsEnabled} className={`toggle toggle--sm${scene.physicsEnabled ? " is-on" : ""}`} onClick={() => setScene({ physicsEnabled: !scene.physicsEnabled })}><span className="toggle__thumb" /></button></div>
        <div className="prop-row"><span>Gravidade</span><div className="inline-actions">
          {[0, 1, 2].map((axis) => <input key={axis} type="number" className="plain-number" step={0.1} value={scene.gravity[axis]} onChange={(event) => { const gravity = [...scene.gravity] as [number, number, number]; gravity[axis] = Number(event.target.value); setScene({ gravity }); }} />)}
        </div></div>
        <div className="prop-row"><span>Iterações</span><input type="number" className="plain-number" min={1} max={30} value={scene.physicsIterations} onChange={(event) => setScene({ physicsIterations: Number(event.target.value) })} /></div>
        <div className="prop-row"><span>Mostrar colisores</span><button type="button" role="switch" aria-checked={scene.physicsDebug} className={`toggle toggle--sm${scene.physicsDebug ? " is-on" : ""}`} onClick={() => setScene({ physicsDebug: !scene.physicsDebug })}><span className="toggle__thumb" /></button></div>
        <div className="prop-row"><span>Prévia da câmera</span><button type="button" role="switch" aria-checked={scene.cameraPreview} className={`toggle toggle--sm${scene.cameraPreview ? " is-on" : ""}`} onClick={() => setScene({ cameraPreview: !scene.cameraPreview })}><span className="toggle__thumb" /></button></div>
      </section>
    </div>
  );
}
