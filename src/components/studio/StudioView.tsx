import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "../../data/projects";
import { createDefaultProject } from "../../engine/pro/defaultProject";
import { loadProjectData } from "../../engine/pro/persist";
import { GameEngine, type ToolMode } from "../../engine/pro/GameEngine";
import type {
  AnimationClip,
  AssetCollection,
  EditorSelection,
  LogEntry,
  NodeData,
  PhysicsInfo,
  RenderSettings,
  SceneSettings,
  UIComponent,
  UIKind,
} from "../../engine/pro/types";
import type { AssetFolderView, StatsView, StudioSelection, TreeViewNode } from "./viewTypes";
import { toTree } from "./viewTypes";
import { HierarchyPanel, InspectorPanel } from "./StudioPanels";
import { ScriptsPanel, StudioDock, type DockTab } from "./StudioDock";
import { SelectBox } from "./SelectBox";
import { UIOverlayLayer } from "./UIOverlayLayer";
import { UI_RESOURCES } from "../../engine/pro/uiResources";
const ModelImportDialog = lazy(() => import("./ModelImportDialog").then((module) => ({ default: module.ModelImportDialog })));
import { ProjectSettingsDialog } from "./ProjectSettingsDialog";
import type { TransformPatch } from "./TransformFields";
import { TouchModeButton } from "../TouchModeButton";
import {
  IconBolt,
  IconCamera,
  IconClose,
  IconCode,
  IconCollapse,
  IconCube,
  IconCursor,
  IconGrid,
  IconMonitor,
  IconExpand,
  IconFrame,
  IconLayers,
  IconMagnet,
  IconMove,
  IconPause,
  IconPlay,
  IconPlus,
  IconRedo,
  IconRotate,
  IconScale,
  IconStop,
  IconPanelBottom,
  IconPanelLeft,
  IconPanelRight,
  IconUndo,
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
  { primitive: "terrain", label: "Terreno" },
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
      items: assets.models.map((model) => ({
        id: model.id,
        name: model.name,
        folder: "models",
        meta: model.format
          ? `${model.format} · ${model.dimensions?.map((value) => value.toFixed(2)).join(" × ") ?? "—"}`
          : model.fileName,
      })),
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


interface StudioViewProps {
  project: Project;
  onExit: () => void;
  onNewProject?: () => void;
  onThumbnail?: (thumbnail: string) => void;
}

export function StudioView({ project, onExit, onNewProject, onThumbnail }: StudioViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const skyboxInputRef = useRef<HTMLInputElement>(null);
  const textureInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const [, setReady] = useState(false);
  const [tree, setTree] = useState<TreeViewNode | null>(null);
  const [selection, setSelection] = useState<StudioSelection | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uiNodes, setUiNodes] = useState<NodeData[]>([]);
  const [dropActive, setDropActive] = useState(false);
  const [assets, setAssets] = useState<AssetFolderView[]>([]);
  const [clips, setClips] = useState<AnimationClip[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [physics, setPhysics] = useState<PhysicsInfo | null>(null);
  const [sceneSettings, setSceneSettings] = useState<SceneSettings | null>(null);
  const [renderSettings, setRenderSettings] = useState<RenderSettings | null>(null);
  const [rendererName, setRendererName] = useState("WebGL 2");

  const [tool, setTool] = useState<ToolMode>("select");
  const [snap, setSnap] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [lastNodeId, setLastNodeId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>("arquivos");
  const [workspaceView, setWorkspaceView] = useState<"scene" | "scripts">("scene");
  const isCompactViewport = () => window.matchMedia("(max-width: 820px)").matches;
  const [compact, setCompact] = useState(isCompactViewport);
  const [panels, setPanels] = useState(() => {
    const compactViewport = isCompactViewport();
    return { left: !compactViewport, right: !compactViewport, dock: false };
  });
  const [viewportFocus, setViewportFocus] = useState(false);
  const panelsBeforeFocus = useRef<{ left: boolean; right: boolean; dock: boolean } | null>(null);
  const [panelSizes, setPanelSizes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("pixel_studio_layout_v1") || "{}") as Partial<{ left: number; right: number; dock: number }>;
      return { left: Math.min(520, Math.max(220, saved.left ?? 300)), right: Math.min(520, Math.max(220, saved.right ?? 300)), dock: Math.min(520, Math.max(160, saved.dock ?? 288)) };
    } catch {
      return { left: 300, right: 300, dock: 288 };
    }
  });
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["root"]));
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [moreMenu, setMoreMenu] = useState(false);
  const [dialog, setDialog] = useState<"shortcuts" | "about" | "settings" | "scenes" | "docs" | null>(null);
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const [toast, setToast] = useState<string | null>(null);
  const [modelFiles, setModelFiles] = useState<File[] | null>(null);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string | undefined>(project.thumbnail);
  const onThumbnailRef = useRef(onThumbnail);
  onThumbnailRef.current = onThumbnail;
  const selHistory = useRef<string[]>([]);
  const selIndex = useRef(-1);
  const suppressHistory = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  const captureCover = (silent = false) => {
    const data = engineRef.current?.captureThumbnail();
    if (!data) {
      if (!silent) notify("Não foi possível capturar a cena atual");
      return;
    }
    setCoverPreview(data);
    onThumbnail?.(data);
    if (!silent) notify("Capa do projeto atualizada");
  };

  const exitStudio = () => {
    captureCover(true);
    onExit();
  };

  const refresh = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const treeData = engine.getTree();
    setTree(treeData.length ? toTree(treeData[0]) : null);
    setUiNodes(engine.getSceneNodes());
    setAssets(toFolders(engine.getAssets()));
    setClips(engine.getClips());
    setLogs(engine.getLogs());
    setPhysics(engine.getPhysicsInfo());
    setSceneSettings(engine.getSceneSettings());
    setRenderSettings(engine.getRenderSettings());
    const history = engine.getHistoryState();
    setCanUndo(history.canUndo);
    setCanRedo(history.canRedo);
  }, []);

  const applySelection = useCallback((next: EditorSelection | null) => {
    if (!next) {
      setSelection(null);
      setSelectedIds(new Set());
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

    let coverTimer = 0;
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
            coverTimer = window.setTimeout(() => {
              if (cancelled) return;
              const thumbnail = engine?.captureThumbnail();
              if (!thumbnail) return;
              setCoverPreview(thumbnail);
              onThumbnailRef.current?.(thumbnail);
            }, 2500);
            const root = engine.getTree()[0];
            if (root) setExpanded(new Set([root.id]));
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
          onUiEvent: (id, event) => notify(`UI ${id.slice(0, 6)} · ${event}`),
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
      window.clearTimeout(coverTimer);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [applySelection, project.name, refresh]);

  const engine = () => engineRef.current;

  useEffect(() => {
    const update = () => {
      setFullscreen(Boolean(document.fullscreenElement));
      setCompact(window.matchMedia("(max-width: 820px)").matches);
    };
    window.addEventListener("resize", update);
    document.addEventListener("fullscreenchange", update);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(null);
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

  useEffect(() => {
    if (!viewportFocus) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setViewportFocus(false);
      if (panelsBeforeFocus.current) setPanels(panelsBeforeFocus.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewportFocus]);

  const changeTool = (next: ToolMode) => {
    engine()?.setTool(next);
    setTool(next);
  };

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px)");
    const apply = () => {
      setCompact(query.matches);
      setPanels({ left: !query.matches, right: !query.matches, dock: false });
    };
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    localStorage.setItem("pixel_studio_layout_v1", JSON.stringify(panelSizes));
  }, [panelSizes]);

  const beginPanelResize = (side: "left" | "right", event: { clientX: number; preventDefault: () => void }) => {
    event.preventDefault();
    const startX = event.clientX;
    const start = panelSizes[side];
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => {
      const delta = side === "left" ? moveEvent.clientX - startX : startX - moveEvent.clientX;
      setPanelSizes((current) => ({ ...current, [side]: Math.min(520, Math.max(220, start + delta)) }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("is-resizing-panels");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const beginDockResize = (event: { clientY: number; preventDefault: () => void }) => {
    event.preventDefault();
    const startY = event.clientY;
    const start = panelSizes.dock;
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => {
      setPanelSizes((current) => ({ ...current, dock: Math.min(520, Math.max(160, start + startY - moveEvent.clientY)) }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("is-resizing-panels");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const enterViewportFocus = () => {
    panelsBeforeFocus.current = panels;
    setViewportFocus(true);
    setPanels({ left: false, right: false, dock: false });
  };

  const exitViewportFocus = () => {
    setViewportFocus(false);
    if (panelsBeforeFocus.current) setPanels(panelsBeforeFocus.current);
  };

  const toggleViewportFocus = () => {
    if (viewportFocus) exitViewportFocus();
    else enterViewportFocus();
  };

  const togglePanel = (panel: "left" | "right" | "dock") => {
    if (viewportFocus) {
      const restored = panelsBeforeFocus.current ?? { left: false, right: false, dock: false };
      setViewportFocus(false);
      setPanels({ ...restored, [panel]: !restored[panel] });
      return;
    }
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

  const addFromPanel = (kind: "group" | "folder" | "mesh" | "light" | "camera" | "sprite" | "particles" | "audio" | UIKind) => {
    const current = engine();
    if (!current) return;
    if (kind === "group") current.addGroup();
    else if (kind === "folder") current.addFolder();
    else if (kind === "mesh") current.addPrimitive("box");
    else if (kind === "light") current.addLight("directional");
    else if (kind === "camera") current.addCamera();
    else if (kind === "sprite") current.addSprite();
    else if (kind === "particles") current.addParticles();
    else if (kind === "audio") current.addAudioNode();
    else if (UI_RESOURCES.some((resource) => resource.kind === kind)) current.addUI(kind as UIKind);
    requestAnimationFrame(refresh);
  };

  const selectTreeNode = (id: string, additive: boolean) => {
    engine()?.selectNode(id);
    setSelectedIds((current) => {
      if (!additive) return new Set([id]);
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const groupSelection = (ids: string[], asFolder: boolean) => {
    if (!engine()) return;
    engine()!.groupNodes(ids, asFolder);
    setSelectedIds(new Set());
    refresh();
  };

  const moveNodes = (ids: string[], parentId: string) => {
    engine()?.moveNodes(ids, parentId);
    refresh();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "g") {
        event.preventDefault();
        groupSelection(Array.from(selectedIds), event.shiftKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIds]);

  const renameNodeById = (id: string) => {
    const node = engine()?.getSceneNodes().find((item) => item.id === id);
    if (!node) return;
    const next = window.prompt("Nome do nó", node.name);
    if (next?.trim()) {
      engine()?.renameNode(id, next.trim());
      refresh();
    }
  };

  const deleteNodeById = (id: string) => {
    engine()?.selectNode(id);
    engine()?.deleteSelectedNode();
    setSelectedIds(new Set());
    refresh();
  };

  const changeUI = (id: string, patch: Partial<UIComponent>) => {
    engine()?.updateUI(id, patch);
    refresh();
  };

  const handleViewportDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    setDropActive(false);
    const current = engine();
    if (!current) return;
    const selected = current.getSelection();
    const selectedNodeId = selected?.kind === "node" ? selected.node.id : null;
    const hit = current.pickPartAt(event.clientX, event.clientY);
    const targetNodeId = hit?.nodeId ?? selectedNodeId;
    const partKey = hit?.partKey ?? null;
    const applyTexture = (textureId: string) => {
      if (!targetNodeId) return false;
      const target = current.getSceneNodes().find((node) => node.id === targetNodeId);
      if (target?.ui && (target.ui.kind === "image" || target.ui.kind === "sprite" || target.ui.kind === "animation2d")) {
        current.updateUI(targetNodeId, { textureId });
        current.selectNode(targetNodeId);
        return true;
      }
      return current.applyTextureToNode(targetNodeId, textureId, partKey);
    };
    const assetPayload = event.dataTransfer.getData("application/x-pixel-asset");
    if (assetPayload) {
      try {
        const payload = JSON.parse(assetPayload) as { kind: string; id: string };
        if (payload.kind === "models") current.addModelNode(payload.id);
        else if (payload.kind === "textures") {
          if (applyTexture(payload.id)) notify(partKey ? "Textura aplicada à parte" : "Textura aplicada");
          else if (current.getWorkspace() === "3d") {
            notify("Arraste a textura sobre um modelo 3D para aplicá-la");
            return;
          } else {
            const id = current.addUI("image");
            current.updateUI(id, { textureId: payload.id });
          }
        } else if (payload.kind === "audio") {
          const id = current.addAudioNode();
          current.updateAudioComponent(id, { assetId: payload.id, autoplay: false });
        } else if (payload.kind === "materials" && targetNodeId) {
          current.setNodeMaterial(targetNodeId, payload.id);
        }
        refresh();
        return;
      } catch { /* fall through to files */ }
    }
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length === 0) return;
    const modelFiles = files.filter((file) => /\.(glb|gltf|fbx|obj|dae|stl)$/i.test(file.name));
    if (modelFiles.length > 0) {
      setModelFiles(modelFiles);
      return;
    }
    const image = files.find((file) => file.type.startsWith("image/"));
    if (image) {
      const textureId = await current.importTexture(image);
      if (textureId) {
        if (applyTexture(textureId)) notify(partKey ? "Textura aplicada à parte" : "Textura aplicada");
        else if (current.getWorkspace() === "3d") notify("Textura importada. Arraste sobre um modelo 3D para aplicá-la");
      }
      refresh();
      return;
    }
    const audio = files.find((file) => file.type.startsWith("audio/"));
    if (audio) { await current.importAudio(audio); refresh(); return; }
    const json = files.find((file) => file.name.endsWith(".json"));
    if (json) { await current.importProject(json); refresh(); return; }
    const script = files.find((file) => /\.(js|ts|txt)$/i.test(file.name));
    if (script) { current.createScript(script.name, await script.text()); refresh(); }
  };

  const saveProject = () => {
    captureCover(true);
    void engine()?.save();
    notify("Projeto salvo");
  };

  const importProject = (file: File) => {
    void engine()?.importProject(file).then(() => refresh());
  };

  const workspace = engine()?.getWorkspace() ?? "3d";
  const cameras = tree ? flatten([tree]).filter((node) => node.type === "camera") : [];

  const openDock = (tab: DockTab) => {
    setDockTab(tab);
    setPanels((current) => ({ ...current, dock: true }));
  };

  const resetLayout = () => {
    setViewportFocus(false);
    panelsBeforeFocus.current = null;
    setPanels({ left: true, right: true, dock: false });
    setPanelSizes({ left: 300, right: 300, dock: 288 });
    notify("Layout restaurado");
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    } catch {
      notify("Não foi possível alternar a tela cheia");
    }
  };

  const renameSelected = () => {
    if (selection?.kind !== "node") return;
    const next = window.prompt("Nome do nó", selection.name);
    if (next?.trim()) {
      engine()?.renameNode(selection.id, next.trim());
      refresh();
    }
  };

  const menus: Array<{ id: string; label: string; items: MenuEntry[] }> = [
    {
      id: "arquivo",
      label: "Arquivo",
      items: [
        { label: "Novo projeto…", action: () => { if (onNewProject) { saveProject(); onNewProject(); } }, disabled: !onNewProject },
        { label: "Abrir projeto JSON…", action: () => importRef.current?.click() },
        { label: "Salvar projeto", shortcut: "Ctrl+S", action: saveProject },
        { label: "Exportar projeto JSON", action: () => engine()?.exportProject() },
        "sep",
        { label: "Importar modelo 3D…", action: () => modelInputRef.current?.click() },
        "sep",
        { label: "Voltar ao Project Manager", action: exitStudio },
      ],
    },
    {
      id: "editar",
      label: "Editar",
      items: [
        { label: "Desfazer", shortcut: "Ctrl+Z", action: () => { engine()?.undo(); refresh(); }, disabled: !canUndo },
        { label: "Refazer", shortcut: "Ctrl+Shift+Z", action: () => { engine()?.redo(); refresh(); }, disabled: !canRedo },
        "sep",
        { label: "Duplicar seleção", shortcut: "Ctrl+D", action: () => { engine()?.duplicateSelectedNode(); refresh(); }, disabled: selection?.kind !== "node" },
        { label: "Renomear seleção…", action: renameSelected, disabled: selection?.kind !== "node" },
        { label: "Excluir seleção", shortcut: "Del", action: () => { engine()?.deleteSelectedNode(); refresh(); }, disabled: selection?.kind !== "node", danger: true },
        "sep",
        { label: "Enquadrar seleção", shortcut: "F", action: () => engine()?.frameSelected(), disabled: selection?.kind !== "node" },
      ],
    },
    {
      id: "projeto",
      label: "Projeto",
      items: [
        { label: "Configurações do projeto…", action: () => setDialog("settings") },
        { label: "Gerenciar cenas…", action: () => setDialog("scenes") },
        { label: "Renomear projeto…", action: () => { const next = window.prompt("Nome do projeto", engine()?.getProjectName() ?? project.name); if (next?.trim()) { engine()?.renameProject(next.trim()); notify("Projeto renomeado"); refresh(); } } },
        "sep",
        { label: "Abrir pasta de recursos", action: () => openDock("arquivos") },
        { label: "Abrir materiais", action: () => openDock("materiais") },
        { label: "Abrir animações", action: () => openDock("animacao") },
        { label: "Abrir recursos 2D", action: () => openDock("2d") },
        "sep",
        { label: "Exportar projeto JSON", action: () => engine()?.exportProject() },
      ],
    },
    {
      id: "cena",
      label: "Cena",
      items: [
        { label: "Executar cena", shortcut: "F5", action: () => { engine()?.play(); refresh(); } },
        { label: "Pausar", action: () => { engine()?.togglePause(); refresh(); }, disabled: !playing },
        { label: "Parar", action: () => { engine()?.stop(); refresh(); }, disabled: !playing },
        "sep",
        { label: "Nova cena 3D", action: () => { engine()?.createScene("3d"); refresh(); } },
        { label: "Nova cena 2D", action: () => { engine()?.createScene("2d"); refresh(); } },
        { label: "Gerenciar cenas…", action: () => setDialog("scenes") },
        { label: "Duplicar cena atual", action: () => { const id = engine()?.getActiveSceneId(); if (id) { engine()?.duplicateScene(id); refresh(); } } },
        "sep",
        { label: "Mostrar grade", action: toggleGrid },
        { label: "Prévia da câmera do jogo", action: toggleCameraPreview },
        "sep",
        ...ADD_ITEMS.map((item) => ({ label: `Adicionar ${item.label}`, action: () => addMesh(item.primitive) })),
        { label: "Adicionar Grupo", action: () => addFromPanel("group") },
        { label: "Adicionar Pasta", action: () => addFromPanel("folder") },
        { label: "Adicionar Câmera 2D", action: () => engine()?.addCamera2D() },
        { label: "Adicionar Luz Direcional", action: () => addFromPanel("light") },
        { label: "Adicionar Câmera", action: () => addFromPanel("camera") },
        { label: "Adicionar Jogador", action: () => { engine()?.addPlayer(); refresh(); } },
        { label: "Adicionar Partículas", action: () => addFromPanel("particles") },
        { label: "Adicionar Áudio", action: () => addFromPanel("audio") },
        ...(workspace === "2d" ? [{ label: "Adicionar Sprite", action: () => addFromPanel("sprite") }] : []),
      ],
    },
    {
      id: "depurar",
      label: "Depurar",
      items: [
        { label: "Executar cena", shortcut: "F5", action: () => { engine()?.play(); refresh(); } },
        { label: "Reiniciar execução", action: () => { engine()?.stop(); engine()?.play(); refresh(); } },
        "sep",
        { label: "Abrir console", action: () => openDock("console") },
        { label: "Limpar console", action: () => { engine()?.clearLogs(); notify("Console limpo"); } },
        { label: "Estatísticas da cena", action: () => { openDock("console"); engine()?.runCommand("stats"); } },
        "sep",
        { label: "Wireframe", action: toggleWireframe },
        { label: "Mostrar colisores", action: () => { const next = !(sceneSettings?.physicsDebug ?? false); engine()?.setSceneSettings({ physicsDebug: next }); setSceneSettings((current) => current ? { ...current, physicsDebug: next } : current); notify(next ? "Colisores visíveis" : "Colisores ocultos"); } },
      ],
    },
    {
      id: "janela",
      label: "Janela",
      items: [
        { label: panels.left ? "Ocultar Cena" : "Mostrar Cena", action: () => togglePanel("left") },
        { label: panels.right ? "Ocultar Inspetor" : "Mostrar Inspetor", action: () => togglePanel("right") },
        { label: panels.dock ? "Ocultar painel inferior" : "Mostrar painel inferior", action: () => togglePanel("dock") },
        "sep",
        { label: viewportFocus ? "Sair do foco do viewport" : "Expandir viewport", action: toggleViewportFocus },
        { label: "Restaurar layout padrão", action: resetLayout },
        "sep",
        { label: fullscreen ? "Sair da tela cheia" : "Tela cheia", action: toggleFullscreen },
      ],
    },
    {
      id: "ajuda",
      label: "Ajuda",
      items: [
        { label: "Atalhos do editor", action: () => setDialog("shortcuts") },
        { label: "Documentação da API", action: () => setDialog("docs") },
        { label: "Sobre o Pixel Engine", action: () => setDialog("about") },
        "sep",
        { label: "Repositório no GitHub", action: () => window.open("https://github.com/hydracpx21/Pixel", "_blank", "noopener,noreferrer") },
        { label: "Reportar problema", action: () => window.open("https://github.com/hydracpx21/Pixel/issues", "_blank", "noopener,noreferrer") },
      ],
    },
  ];

  const status = playing ? (paused ? "Pausado" : "Executando") : "Pronto";
  const tone = playing ? (paused ? "paused" : "playing") : "ready";

  return (
    <div className={`studio${compact ? " studio--compact" : ""}${viewportFocus ? " studio--viewport-focus" : ""}`}>
      <input ref={importRef} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; if (file) importProject(file); event.target.value = ""; }} />
      <input ref={textureInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; if (file) void engine()?.importTexture(file).then(refresh); event.target.value = ""; }} />
      <input id="skybox-file-input" ref={skyboxInputRef} type="file" multiple accept=".fbx,.obj,.dae,.gltf,.glb,.stl,.mtl,.bin,model/gltf-binary,model/gltf+json" style={{ display: "none" }} onChange={(event) => { const files = Array.from(event.target.files ?? []); const current = engine(); if (files.length > 0 && current) void current.importSkybox(files).then(refresh); event.target.value = ""; }} />
      <input ref={audioInputRef} type="file" accept="audio/*" style={{ display: "none" }} onChange={(event) => { const file = event.target.files?.[0]; if (file) void engine()?.importAudio(file).then(refresh); event.target.value = ""; }} />
      <input
        ref={modelInputRef}
        type="file"
        multiple
        accept=".fbx,.obj,.dae,.gltf,.glb,.stl,.mtl,.bin,model/gltf-binary,model/gltf+json,image/*"
        style={{ display: "none" }}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) setModelFiles(files);
          event.target.value = "";
        }}
      />
      <header className="studio-menubar">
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
        <div className="studio-workspaces" role="tablist" aria-label="Workspaces">
          <button type="button" role="tab" aria-selected={workspace === "2d" && workspaceView === "scene"} className={workspace === "2d" && workspaceView === "scene" ? "is-active" : ""} onClick={() => { setWorkspaceView("scene"); engine()?.setWorkspace("2d"); refresh(); }}><IconGrid size={16} /><span>UI</span></button>
          <button type="button" role="tab" aria-selected={workspace === "3d" && workspaceView === "scene"} className={workspace === "3d" && workspaceView === "scene" ? "is-active" : ""} onClick={() => { setWorkspaceView("scene"); engine()?.setWorkspace("3d"); refresh(); }}><IconCube size={16} /><span>3D</span></button>
          <button type="button" role="tab" aria-selected={workspaceView === "scripts"} className={workspaceView === "scripts" ? "is-active" : ""} onClick={() => { setWorkspaceView("scripts"); setPanels((current) => ({ ...current, dock: false })); }}><IconCode size={16} /><span>Scripts</span></button>
          <button type="button" role="tab" aria-selected={playing && workspaceView === "scene"} className={playing && workspaceView === "scene" ? "is-active" : ""} onClick={() => { setWorkspaceView("scene"); engine()?.play(); refresh(); }}><IconMonitor size={16} /><span>Jogo</span></button>
        </div>
        <div className="studio-menubar__transport">
          <button type="button" className={`transport-btn transport-btn--play${playing && !paused ? " is-active" : ""}`} onClick={() => engine()?.play()} title="Executar (Espaço)" aria-label="Executar"><IconPlay size={17} /></button>
          <button type="button" className={`transport-btn${paused ? " is-active" : ""}`} onClick={() => { engine()?.togglePause(); refresh(); }} disabled={!playing} title="Pausar" aria-label="Pausar"><IconPause size={16} /></button>
          <button type="button" className="transport-btn" onClick={() => { engine()?.stop(); refresh(); }} disabled={!playing} title="Parar" aria-label="Parar"><IconStop size={15} /></button>
        </div>
        <div className="studio-menubar__controls">
          <TouchModeButton className="window-btn" />
          <button type="button" className="icon-btn window-btn studio-exit-btn" onClick={exitStudio} aria-label="Fechar projeto" title="Fechar projeto"><IconClose size={18} /></button>
        </div>
      </header>

      {compact && (panels.left || panels.right || panels.dock) ? (
        <div className="studio-mobile-scrim" onClick={() => setPanels({ left: false, right: false, dock: false })} />
      ) : null}

      <div className={`studio__main${workspaceView === "scripts" ? " is-hidden" : ""}`} style={{ gridTemplateColumns: compact ? "minmax(0, 1fr)" : `${panels.left ? panelSizes.left : 0}px minmax(0, 1fr) ${panels.right ? panelSizes.right : 0}px` }}>
        {panels.left ? (
          <div className="studio__left">
            {tree ? (
              <HierarchyPanel
                tree={tree}
                selectedId={selection?.kind === "node" ? selection.id : null}
                selectedIds={selectedIds}
                expanded={expanded}
                onToggleExpand={(id) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; })}
                onSelect={selectTreeNode}
                onToggleVisible={(id, visible) => engine()?.setNodeVisible(id, visible)}
                onClose={() => togglePanel("left")}
                onAdd={addFromPanel}
                onImport={() => { setPanels((current) => ({ ...current, dock: true })); setDockTab("arquivos"); }}
                onGroup={groupSelection}
                onAddFolder={() => { engine()?.addFolder(); refresh(); }}
                onRename={renameNodeById}
                onDelete={deleteNodeById}
                onMoveNodes={moveNodes}
                workspace={workspace}
              />
            ) : null}
            <div className="panel-resizer panel-resizer--right" onPointerDown={(event) => beginPanelResize("left", event)} />
          </div>
        ) : null}

        <div className="studio__center">
          <div className="viewport__tabs">
            {(engine()?.getScenes() ?? []).filter((scene) => scene.workspace === workspace).map((scene) => (
              <button key={scene.id} type="button" className={`viewport__tab${scene.id === engine()?.getActiveSceneId() ? " is-active" : ""}`} onClick={() => { const current = engine(); current?.setScene(scene.id); const root = current?.getTree()[0]; if (root) setExpanded((prev) => new Set(prev).add(root.id)); refresh(); }}>
                <IconCube size={14} />{scene.name}
              </button>
            ))}
            <button type="button" className="viewport__tab-add" onClick={() => { const current = engine(); current?.createScene(workspace); const root = current?.getTree()[0]; if (root) setExpanded((prev) => new Set(prev).add(root.id)); refresh(); }} aria-label="Nova cena vazia" title="Nova cena vazia"><IconPlus size={14} /></button>
            <div className="viewport__tabs-right">
              {viewportFocus ? <span className="viewport-focus-badge"><i /> Foco</span> : null}
              <button
                type="button"
                className={`viewport-expand${viewportFocus ? " is-active" : ""}`}
                onClick={toggleViewportFocus}
                aria-pressed={viewportFocus}
                aria-label={viewportFocus ? "Sair do foco do viewport" : "Expandir viewport"}
                title={viewportFocus ? "Sair do foco do viewport (Esc)" : "Expandir viewport"}
              >
                {viewportFocus ? <IconCollapse size={14} /> : <IconExpand size={14} />}
                <span>{viewportFocus ? "Sair do foco" : "Expandir"}</span>
              </button>
            </div>
          </div>

          <div className="studio-toolbar">
            <div className="studio-toolbar__group">
              <button type="button" className={`tool-btn${tool === "select" ? " is-active" : ""}`} onClick={() => changeTool("select")} title="Selecionar (Q)" aria-label="Selecionar"><IconCursor size={16} /></button>
              <button type="button" className={`tool-btn${tool === "translate" ? " is-active" : ""}`} onClick={() => changeTool("translate")} title="Mover (W)" aria-label="Mover"><IconMove size={16} /></button>
              <button type="button" className={`tool-btn${tool === "rotate" ? " is-active" : ""}`} onClick={() => changeTool("rotate")} title="Girar (E)" aria-label="Girar"><IconRotate size={16} /></button>
              <button type="button" className={`tool-btn${tool === "scale" ? " is-active" : ""}`} onClick={() => changeTool("scale")} title="Escalar (R)" aria-label="Escalar"><IconScale size={16} /></button>
              <span className="toolbar-sep" />
              <button type="button" className={`tool-btn${sceneSettings?.gridVisible ? " is-active" : ""}`} onClick={toggleGrid} title="Mostrar grade" aria-label="Mostrar grade"><IconGrid size={16} /></button>
              <button type="button" className={`tool-btn${snap ? " is-active" : ""}`} onClick={() => { const next = !snap; setSnap(next); engine()?.setSnap(next, 0.1); }} title="Encaixar na grade" aria-label="Encaixar na grade"><IconMagnet size={16} /></button>
              <button type="button" className={`tool-btn${wireframe ? " is-active" : ""}`} onClick={toggleWireframe} title="Modo wireframe" aria-label="Modo wireframe"><IconLayers size={16} /></button>
              <button type="button" className={`tool-btn${sceneSettings?.cameraPreview ? " is-active" : ""}`} onClick={toggleCameraPreview} title="Prévia da câmera do jogo" aria-label="Prévia da câmera do jogo"><IconCamera size={16} /></button>
              <button type="button" className="tool-btn" onClick={() => engine()?.frameSelected()} title="Enquadrar seleção (F)" aria-label="Enquadrar seleção"><IconFrame size={16} /></button>
            </div>
            <div className="studio-toolbar__add studio-menu">
              <button type="button" className="add-btn" onClick={() => setMoreMenu((value) => !value)}><IconPlus size={14} />Adicionar</button>
              {moreMenu ? (
                <div className="menu-dropdown menu-dropdown--left">
                  {ADD_ITEMS.map((item) => (
                    <button key={item.primitive} type="button" className="menu-dropdown__item" onClick={() => { addMesh(item.primitive); setMoreMenu(false); }}><span>{item.label}</span></button>
                  ))}
                  {(engine()?.getAssets().models ?? []).length > 0 ? (
                    <>
                      <div className="menu-dropdown__sep" />
                      {(engine()?.getAssets().models ?? []).map((model) => (
                        <button key={model.id} type="button" className="menu-dropdown__item" onClick={() => { engine()?.addModelNode(model.id); setMoreMenu(false); refresh(); }}><span>{model.name}</span><small>Modelo</small></button>
                      ))}
                    </>
                  ) : null}
                  {workspace === "2d" ? (
                    <>
                      <div className="menu-dropdown__sep" />
                      {UI_RESOURCES.map((resource) => (
                        <button key={resource.kind} type="button" className="menu-dropdown__item" onClick={() => { engine()?.addUI(resource.kind); setMoreMenu(false); refresh(); }}><span>{resource.label}</span><small>2D</small></button>
                      ))}
                    </>
                  ) : null}
                  <div className="menu-dropdown__sep" />
                  <button type="button" className="menu-dropdown__item" onClick={() => { addFromPanel("group"); setMoreMenu(false); }}><span>Grupo</span></button>
                  <button type="button" className="menu-dropdown__item" onClick={() => { addFromPanel("folder"); setMoreMenu(false); }}><span>Pasta</span></button>
                  <button type="button" className="menu-dropdown__item" onClick={() => { engine()?.addLight("directional"); setMoreMenu(false); }}><span>Luz</span></button>
                  <button type="button" className="menu-dropdown__item" onClick={() => { engine()?.addCamera(); setMoreMenu(false); }}><span>Câmera</span></button>
                </div>
              ) : null}
            </div>
            <div className="studio-toolbar__group studio-toolbar__group--right">
              <button type="button" className="tool-btn" onClick={() => { engine()?.undo(); refresh(); }} disabled={!canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer"><IconUndo size={16} /></button>
              <button type="button" className="tool-btn" onClick={() => { engine()?.redo(); refresh(); }} disabled={!canRedo} title="Refazer (Ctrl+Shift+Z)" aria-label="Refazer"><IconRedo size={16} /></button>
              <button type="button" className={`tool-btn panel-toggle${panels.left ? " is-active" : ""}`} onClick={() => togglePanel("left")} title="Painel Cena" aria-label="Painel Cena"><IconPanelLeft size={18} /></button>
              <button type="button" className={`tool-btn panel-toggle${panels.right ? " is-active" : ""}`} onClick={() => togglePanel("right")} title="Painel Inspetor" aria-label="Painel Inspetor"><IconPanelRight size={18} /></button>
              <button type="button" className={`tool-btn panel-toggle${panels.dock ? " is-active" : ""}`} onClick={() => togglePanel("dock")} title="Painel inferior" aria-label="Painel inferior"><IconPanelBottom size={18} /></button>
            </div>
          </div>

          <section className={`viewport${dropActive ? " is-drop-active" : ""}`} onDragOver={(event) => { event.preventDefault(); setDropActive(true); }} onDragLeave={() => setDropActive(false)} onDrop={handleViewportDrop}>
            <div className="viewport__canvas-wrap">
              <div className="viewport__overlay-tools">
                <SelectBox
                  className="viewport__chip"
                  value={engine()?.getActiveCameraId() ?? ""}
                  onChange={(next) => { engine()?.setActiveCamera(next || null); refresh(); }}
                  ariaLabel="Câmera ativa"
                  options={[{ value: "", label: "Nenhuma câmera ativa" }, ...cameras.map((camera) => ({ value: camera.id, label: camera.name }))]}
                />
                <button type="button" className={`viewport__chip${sceneSettings?.cameraPreview ? " is-active" : ""}`} onClick={toggleCameraPreview}>{sceneSettings?.cameraPreview ? "Câmera do jogo" : "Perspectiva"}</button>
              </div>
              <canvas ref={canvasRef} className="viewport__canvas" />
              {workspace === "2d" ? (
                <UIOverlayLayer
                  nodes={uiNodes}
                  selectedId={selection?.kind === "node" ? selection.id : null}
                  textures={engine()?.getAssets().textures ?? []}
                  playing={playing}
                  onSelect={(id) => selectTreeNode(id, false)}
                  onChangeUI={changeUI}
                  onMoveNode={(id, position) => { engine()?.updateTransform(id, { position }); refresh(); }}
                  onUiEvent={(id, event) => { engine()?.triggerUiEvent(id, event); notify(`Evento UI: ${event}`); }}
                />
              ) : null}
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
            <div className="panel-resizer panel-resizer--left" onPointerDown={(event) => beginPanelResize("right", event)} />
          </div>
        ) : null}
      </div>

      {workspaceView === "scripts" ? (
        <div className="studio__scripts-workspace">
          <ScriptsPanel engine={engine()} selection={selection} onRefresh={refresh} onNotify={notify} full />
        </div>
      ) : null}

      <StudioDock
        open={panels.dock && workspaceView === "scene"}
        status={status}
        tone={tone}
        tab={dockTab}
        onTab={(next) => {
          if (panels.dock && next === dockTab) {
            setPanels((current) => ({ ...current, dock: false }));
          } else {
            setDockTab(next);
            setPanels((current) => ({ ...current, dock: true }));
          }
        }}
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
        onModelFiles={(files) => setModelFiles(files)}
        height={panelSizes.dock}
        hidden={workspaceView === "scripts"}
        onResizeStart={beginDockResize}
      />

      {menuOpen || moreMenu ? <div className="menu-scrim" onClick={() => { setMenuOpen(null); setMoreMenu(false); }} /> : null}

      {dialog ? (
        <div className="studio-dialog-scrim" onClick={() => setDialog(null)}>
          <div className={`studio-dialog${dialog === "settings" ? " studio-dialog--settings" : dialog === "scenes" ? " studio-dialog--wide" : ""}`} onClick={(event) => event.stopPropagation()}>
            <header>
              <h2>{dialog === "shortcuts" ? "Atalhos do Studio" : dialog === "about" ? "Sobre o Pixel Engine" : dialog === "scenes" ? "Gerenciar Cenas" : dialog === "docs" ? "Documentação da API" : "Configurações do Projeto"}</h2>
              <button type="button" className="panel-close" onClick={() => setDialog(null)} aria-label="Fechar"><IconClose size={15} /></button>
            </header>
            {dialog === "shortcuts" ? (
              <div className="shortcut-list">
                {[
                  ["Q / W / E / R", "Selecionar, mover, girar e escalar"],
                  ["Ctrl + Z", "Desfazer"],
                  ["Ctrl + Shift + Z", "Refazer"],
                  ["Ctrl + D", "Duplicar seleção"],
                  ["Ctrl + G", "Agrupar seleção"],
                  ["Ctrl + Shift + G", "Criar pasta com a seleção"],
                  ["Delete", "Excluir seleção"],
                  ["Espaço", "Executar ou pausar"],
                  ["F", "Focar seleção"],
                  ["F5", "Executar cena"],
                  ["Ctrl + S", "Salvar projeto"],
                ].map(([keys, description]) => <div key={keys} className="shortcut-row"><kbd>{keys}</kbd><span>{description}</span></div>)}
              </div>
            ) : dialog === "about" ? (
              <div className="about-studio">
                <h3>Pixel Engine</h3>
                <p>Engine 2D e 3D com cenas reais, grafo de nós, PBR/Toon/Unlit/Shader, texturas, luzes e sombras, física cannon-es/planck, animação por keyframes, câmeras, scripts e biblioteca única de recursos.</p>
                <div className="about-studio__meta"><span>Versão 1.0.0</span><span>{rendererName}</span><span>Three.js r187</span></div>
              </div>
            ) : dialog === "settings" ? (
              <ProjectSettingsDialog engine={engine()} scene={sceneSettings} render={renderSettings} cover={coverPreview} onRefresh={refresh} onImportSkybox={() => skyboxInputRef.current?.click()} onCaptureCover={() => captureCover()} onClose={() => setDialog(null)} />
            ) : dialog === "scenes" ? (
              <SceneManagerDialog engine={engine()} onRefresh={refresh} onClose={() => setDialog(null)} />
            ) : (
              <ApiDocsDialog />
            )}
          </div>
        </div>
      ) : null}

      {modelFiles ? (
        <Suspense fallback={null}>
        <ModelImportDialog
          files={modelFiles}
          onCancel={() => setModelFiles(null)}
          onConfirm={(model, addToScene) => {
            engine()?.commitImportedModel(model, addToScene);
            setModelFiles(null);
            setPanels((current) => ({ ...current, left: true, right: true }));
            notify(`${model.format} importado com escala original`);
            requestAnimationFrame(refresh);
          }}
        />
        </Suspense>
      ) : null}

      {toast ? <div className="studio-toast" role="status"><IconBolt size={15} />{toast}</div> : null}
    </div>
  );
}

function SceneManagerDialog({ engine, onRefresh, onClose }: { engine: GameEngine | null; onRefresh: () => void; onClose: () => void }) {
  const scenes = engine?.getScenes() ?? [];
  const activeId = engine?.getActiveSceneId();
  return (
    <div className="scene-manager">
      <div className="scene-manager__actions">
        <button type="button" className="ghost-btn" onClick={() => { engine?.createScene("3d"); onRefresh(); }}>+ Nova cena 3D</button>
        <button type="button" className="ghost-btn" onClick={() => { engine?.createScene("2d"); onRefresh(); }}>+ Nova cena 2D</button>
      </div>
      <div className="scene-list">
        {scenes.map((scene) => (
          <div key={scene.id} className={`scene-row${scene.id === activeId ? " is-active" : ""}`}>
            <span className="scene-row__badge">{scene.workspace.toUpperCase()}</span>
            <input
              className="scene-row__name"
              defaultValue={scene.name}
              aria-label={`Nome da cena ${scene.name}`}
              onBlur={(event) => { if (event.target.value.trim() && event.target.value.trim() !== scene.name) { engine?.renameScene(scene.id, event.target.value); onRefresh(); } }}
            />
            <button type="button" className="ghost-btn" disabled={scene.id === activeId} onClick={() => { engine?.setScene(scene.id); onRefresh(); }}>{scene.id === activeId ? "Ativa" : "Abrir"}</button>
            <button type="button" className="ghost-btn" onClick={() => { engine?.duplicateScene(scene.id); onRefresh(); }}>Duplicar</button>
            <button type="button" className="ghost-btn ghost-btn--danger" disabled={scenes.length <= 1} onClick={() => { if (engine?.deleteScene(scene.id)) onRefresh(); }}>Excluir</button>
          </div>
        ))}
      </div>
      <p className="panel-empty">Renomeie no campo, alterne com Abrir ou duplique uma cena completa, incluindo nós, animações e configurações.</p>
      <div className="scene-manager__footer"><button type="button" className="ghost-btn" onClick={onClose}>Fechar</button></div>
    </div>
  );
}

function ApiDocsDialog() {
  return (
    <div className="api-docs">
      <p>Scripts de nó usam o objeto <code>api</code>. O código deve retornar um objeto com <code>start</code> e/ou <code>update</code>.</p>
      <h3>Nó e entrada</h3>
      <pre>{`api.node.position / rotation / scale
api.node.setPosition(x, y, z)
api.input.isDown("KeyW")
api.time, api.delta`}</pre>
      <h3>Cena e objetos</h3>
      <pre>{`api.scene.find("Nome do nó")
api.scene.nodeCount()
api.scene.spawn("cube", [x, y, z])`}</pre>
      <h3>Atmosfera e clima</h3>
      <pre>{`api.atmosphere.setTime(18.5)
api.atmosphere.setWeather("rain", 0.8)
api.atmosphere.setSky({ cloudCoverage: 0.7 })
api.atmosphere.setClouds({ cloudSpeed: 1.2 })`}</pre>
      <h3>Animação de modelos</h3>
      <pre>{`api.animation.clips
api.animation.playModel("Walk")
api.animation.stopModel()`}</pre>
      <p>As configurações completas de céu, clima, renderização e física ficam em <strong>Projeto → Configurações do projeto</strong>.</p>
    </div>
  );
}
