import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "../data/projects";
import { createDefaultProject } from "../engine/pro/defaultProject";
import { loadProjectData } from "../engine/pro/persist";
import { GameEngine, type ToolMode } from "../engine/pro/GameEngine";
import type {
  AnimationClip,
  AssetCollection,
  EditorSelection,
  LogEntry,
  NodeData,
  PhysicsInfo,
  RenderSettings,
  RendererInfo,
  SaveState,
  SceneSettings,
  UIComponent,
  UIKind,
} from "../engine/pro/types";
import type { SnapshotMeta } from "../engine/pro/persist";
import { CollabPanel } from "./CollabPanel";
import { ExportDialog } from "./ExportDialog";
import { McpPanel } from "./McpPanel";
import { useCollab } from "./useCollab";
import type { AssetFolderView, StatsView, StudioSelection, TreeViewNode } from "../components/studio/viewTypes";
import { toTree } from "../components/studio/viewTypes";
import { HierarchyPanel, InspectorPanel } from "../components/studio/StudioPanels";
import { ScriptsPanel, StudioDock, type DockTab } from "../components/studio/StudioDock";
import { FileExplorer } from "../components/studio/FileExplorer";
import { SelectBox } from "../components/studio/SelectBox";
import { UIOverlayLayer } from "../components/studio/UIOverlayLayer";
const ModelImportDialog = lazy(() => import("../components/studio/ModelImportDialog").then((module) => ({ default: module.ModelImportDialog })));
import { ProjectSettingsDialog } from "../components/studio/ProjectSettingsDialog";
import { SceneManagerPanel } from "../components/studio/SceneManagerPanel";
import { UI_RESOURCES } from "../engine/pro/uiResources";
import { captureUiThumbnail } from "./uiThumbnail";
import type { TransformPatch } from "../components/studio/TransformFields";
import {
  IconBolt,
  IconBug,
  IconCamera,
  IconClose,
  IconCode,
  IconCollapse,
  IconCube,
  IconCursor,
  IconExpand,
  IconFilm,
  IconFrame,
  IconGrid,
  IconLayers,
  IconMagnet,
  IconMove,
  IconPanelBottom,
  IconPanelLeft,
  IconPanelRight,
  IconPause,
  IconPlay,
  IconPlus,
  IconRotate,
  IconScale,
  IconStop,
  IconTerminal,
  IconUsers,
} from "../components/icons";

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

const BOTTOM_TABS: DockTab[] = ["console", "animacao", "shader", "fisica", "terreno", "plugins", "2d", "depurador"];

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
        meta: model.format ? `${model.format} · ${model.dimensions?.map((value) => value.toFixed(2)).join(" × ") ?? "—"}` : model.fileName,
      })),
    },
    {
      id: "scripts",
      name: "Scripts",
      items: assets.scripts.map((script) => ({ id: script.id, name: script.name, folder: "scripts", meta: script.compileError ? "erro" : "ok" })),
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

interface StudioProps {
  project: Project;
  onExit: () => void;
  onNewProject?: () => void;
  onThumbnail?: (thumbnail: string) => void;
}

export function Studio({ project, onExit, onNewProject, onThumbnail }: StudioProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const skyboxInputRef = useRef<HTMLInputElement>(null);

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
  const [workspaceView, setWorkspaceView] = useState<"scene" | "script">("scene");
  const [compact, setCompact] = useState(() => window.matchMedia("(max-width: 1080px)").matches);
  const [panels, setPanels] = useState(() => {
    const narrow = window.matchMedia("(max-width: 1080px)").matches;
    return { left: !narrow, right: !narrow, bottom: false };
  });
  const [leftWidth, setLeftWidth] = useState(320);
  const [rightWidth, setRightWidth] = useState(320);
  const [splitRatio, setSplitRatio] = useState(0.44);
  const [bottomHeight, setBottomHeight] = useState(230);
  const [dockTab, setDockTab] = useState<DockTab>("console");
  const [viewportFocus, setViewportFocus] = useState(false);
  const panelsBeforeFocus = useRef<{ left: boolean; right: boolean; bottom: boolean } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(["root"]));
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [dialog, setDialog] = useState<"shortcuts" | "about" | "settings" | "scenes" | "recovery" | "mcp" | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "saved", at: Date.now() });
  const [rendererInfo, setRendererInfo] = useState<RendererInfo | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [collabOpen, setCollabOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [modelFiles, setModelFiles] = useState<File[] | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | undefined>(project.thumbnail);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);

  const selHistory = useRef<string[]>([]);
  const selIndex = useRef(-1);
  const suppressHistory = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);
  const collab = useCollab(project, () => engineRef.current);
  const collabRef = useRef(collab);
  collabRef.current = collab;

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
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
      const asset = engineRef.current?.getAsset<{ name?: string }>(next.assetKind, next.assetId);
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
          },
          onTree: () => refresh(),
          onSelection: applySelection,
          onSaveState: setSaveState,
          onRenderer: setRendererInfo,
          onProjectChange: (data) => collabRef.current.handleProjectChange(data),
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
      (window as unknown as { __reEngine?: GameEngine }).__reEngine = engine;
      if (!cancelled) refresh();
    };
    void boot();

    return () => {
      cancelled = true;
      engineRef.current?.setTerrainBrush(null);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [applySelection, project.id, project.name, refresh]);

  const engine = () => engineRef.current;
  const workspace = engine()?.getWorkspace() ?? "3d";

  useEffect(() => {
    collabRef.current.sendPresence(selection ? { kind: selection.kind, name: selection.name } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection?.kind === "node" ? selection.id : null]);

  const openRecovery = async () => {
    const list = (await engine()?.listSnapshots()) ?? [];
    setSnapshots(list);
    setDialog("recovery");
  };

  const restoreSnapshot = async (snapshotId: string) => {
    const restored = await engine()?.restoreSnapshot(snapshotId);
    if (restored) {
      setDialog(null);
      refresh();
      notify("Alterações recuperadas");
    } else {
      notify("Não foi possível recuperar esta versão");
    }
  };

  useEffect(() => {
    const update = () => setCompact(window.matchMedia("(max-width: 1080px)").matches);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(null);
        setAddOpen(false);
        setDialog(null);
        if (viewportFocus) exitViewportFocus();
      }
      if (event.key === "F5") {
        event.preventDefault();
        engine()?.play();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "g") {
        event.preventDefault();
        if (selectedIds.size > 0) groupSelection(Array.from(selectedIds), event.shiftKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, viewportFocus]);

  const beginPanelResize = (side: "left" | "right", event: { clientX: number; preventDefault: () => void }) => {
    event.preventDefault();
    const startX = event.clientX;
    const start = side === "left" ? leftWidth : rightWidth;
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => {
      const delta = side === "left" ? moveEvent.clientX - startX : startX - moveEvent.clientX;
      if (side === "left") setLeftWidth(Math.min(560, Math.max(240, start + delta)));
      else setRightWidth(Math.min(560, Math.max(250, start + delta)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("is-resizing-panels");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const beginSplitResize = (event: { clientY: number; preventDefault: () => void; currentTarget: EventTarget & HTMLElement }) => {
    event.preventDefault();
    const startY = event.clientY;
    const start = splitRatio;
    const height = event.currentTarget.parentElement?.clientHeight ?? 600;
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => setSplitRatio(Math.min(0.8, Math.max(0.2, start + (moveEvent.clientY - startY) / height)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("is-resizing-panels");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const beginBottomResize = (event: { clientY: number; preventDefault: () => void }) => {
    event.preventDefault();
    const startY = event.clientY;
    const start = bottomHeight;
    document.body.classList.add("is-resizing-panels");
    const move = (moveEvent: PointerEvent) => setBottomHeight(Math.min(560, Math.max(150, start + startY - moveEvent.clientY)));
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
    setPanels({ left: false, right: false, bottom: false });
  };
  const exitViewportFocus = () => {
    setViewportFocus(false);
    if (panelsBeforeFocus.current) setPanels(panelsBeforeFocus.current);
  };
  const toggleViewportFocus = () => (viewportFocus ? exitViewportFocus() : enterViewportFocus());

  const togglePanel = (panel: "left" | "right" | "bottom") => {
    if (viewportFocus) {
      const restored = panelsBeforeFocus.current ?? { left: false, right: false, bottom: false };
      setViewportFocus(false);
      setPanels({ ...restored, [panel]: !restored[panel] });
      return;
    }
    setPanels((current) => (compact ? { left: false, right: false, bottom: false, [panel]: !current[panel] } : { ...current, [panel]: !current[panel] }));
  };

  const openBottom = (tab: DockTab) => {
    setDockTab(tab);
    setPanels((current) => ({ ...current, bottom: true }));
  };

  const changeTool = (next: ToolMode) => {
    engine()?.setTool(next);
    setTool(next);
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
    if (UI_RESOURCES.some((resource) => resource.kind === kind)) current.addUI(kind as UIKind);
    else if (kind === "group") current.addGroup();
    else if (kind === "folder") current.addFolder();
    else if (kind === "mesh") current.addPrimitive("box");
    else if (kind === "light") current.addLight("directional");
    else if (kind === "camera") current.addCamera();
    else if (kind === "particles") current.addParticles();
    else if (kind === "audio") current.addAudioNode();
    requestAnimationFrame(refresh);
  };

  const selectTreeNode = (id: string, additive: boolean) => {
    setAddOpen(false);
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
    if (!engine() || ids.length === 0) return;
    engine()!.groupNodes(ids, asFolder);
    setSelectedIds(new Set());
    refresh();
  };

  const moveNodes = (ids: string[], parentId: string) => {
    engine()?.moveNodes(ids, parentId);
    refresh();
  };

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
    const models = files.filter((file) => /\.(glb|gltf|fbx|obj|dae|stl)$/i.test(file.name));
    if (models.length > 0) {
      setModelFiles(models);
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

  const captureCover = async () => {
    if (workspace === "2d" && uiNodes.length > 0) {
      const thumbnail = await captureUiThumbnail(uiNodes, engine()?.getAssets().textures ?? []);
      if (thumbnail) return thumbnail;
    }
    return engine()?.captureThumbnail() ?? undefined;
  };

  const saveProject = async () => {
    const thumbnail = await captureCover();
    if (thumbnail) {
      setCoverPreview(thumbnail);
      onThumbnail?.(thumbnail);
    }
    void engine()?.save();
    notify("Projeto salvo");
  };

  const importProject = (file: File) => {
    void engine()?.importProject(file).then(() => refresh());
  };

  const exitStudio = async () => {
    const thumbnail = await captureCover();
    if (thumbnail) onThumbnail?.(thumbnail);
    onExit();
  };

  const cameras = tree ? flatten([tree]).filter((node) => node.type === "camera") : [];
  const scenes = (engine()?.getScenes() ?? []).filter((scene) => scene.workspace === workspace);

  const renameSelected = () => {
    if (selection?.kind !== "node") return;
    const next = window.prompt("Nome do nó", selection.name);
    if (next?.trim()) {
      engine()?.renameNode(selection.id, next.trim());
      refresh();
    }
  };

  const resetLayout = () => {
    setViewportFocus(false);
    panelsBeforeFocus.current = null;
    setPanels({ left: true, right: true, bottom: false });
    setSplitRatio(0.44);
    setLeftWidth(320);
    setRightWidth(320);
    setBottomHeight(230);
    notify("Layout restaurado");
  };

  const menus: Array<{ id: string; label: string; items: MenuEntry[] }> = [
    {
      id: "arquivo",
      label: "Arquivo",
      items: [
        { label: "Novo projeto…", action: () => { if (onNewProject) { saveProject(); onNewProject(); } }, disabled: !onNewProject },
        { label: "Importar projeto JSON…", action: () => importRef.current?.click() },
        { label: "Salvar projeto", shortcut: "Ctrl+S", action: saveProject },
        { label: "Recuperar alterações…", action: () => void openRecovery() },
        { label: "Exportar projeto JSON", action: () => engine()?.exportProject() },
        { label: "Exportar jogo independente…", action: () => setExportOpen(true) },
        "sep",
        { label: "Importar modelo 3D…", action: () => modelInputRef.current?.click() },
        "sep",
        { label: "Voltar ao gerenciador", action: exitStudio },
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
        { label: "Agrupar seleção", shortcut: "Ctrl+G", action: () => groupSelection(Array.from(selectedIds), false), disabled: selectedIds.size === 0 },
        { label: "Enquadrar seleção", shortcut: "F", action: () => engine()?.frameSelected(), disabled: selection?.kind !== "node" },
      ],
    },
    {
      id: "no",
      label: "Nó",
      items: workspace === "2d" ? [
        ...UI_RESOURCES.map((resource) => ({ label: `Adicionar ${resource.label}`, action: () => addFromPanel(resource.kind) })),
        "sep",
        { label: "Adicionar Grupo", action: () => addFromPanel("group") },
        { label: "Adicionar Pasta", action: () => addFromPanel("folder") },
      ] : [
        ...ADD_ITEMS.map((item) => ({ label: `Adicionar ${item.label}`, action: () => addMesh(item.primitive) })),
        "sep",
        { label: "Adicionar Grupo", action: () => addFromPanel("group") },
        { label: "Adicionar Pasta", action: () => addFromPanel("folder") },
        { label: "Adicionar Luz Direcional", action: () => addFromPanel("light") },
        { label: "Adicionar Câmera", action: () => addFromPanel("camera") },
        { label: "Adicionar Partículas", action: () => addFromPanel("particles") },
        { label: "Adicionar Áudio", action: () => addFromPanel("audio") },
        "sep",
        { label: "Adicionar Jogador", action: () => { engine()?.addPlayer(); refresh(); } },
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
        { label: "Abrir animações", action: () => openBottom("animacao") },
        { label: "Abrir shaders", action: () => openBottom("shader") },
        { label: "Abrir física", action: () => openBottom("fisica") },
        { label: "Abrir terreno", action: () => openBottom("terreno") },
        { label: "Abrir recursos 2D", action: () => openBottom("2d") },
        { label: "Abrir plugins", action: () => openBottom("plugins") },
        "sep",
        { label: "Servidores MCP…", action: () => setDialog("mcp") },
        { label: "Exportar projeto JSON", action: () => engine()?.exportProject() },
      ],
    },
    {
      id: "depurar",
      label: "Depurar",
      items: [
        { label: "Executar cena", shortcut: "F5", action: () => { engine()?.play(); refresh(); } },
        { label: "Reiniciar execução", action: () => { engine()?.stop(); engine()?.play(); refresh(); } },
        "sep",
        { label: "Abrir console", action: () => openBottom("console") },
        { label: "Limpar console", action: () => { engine()?.clearLogs(); notify("Console limpo"); } },
        { label: "Estatísticas da cena", action: () => { openBottom("console"); engine()?.runCommand("stats"); } },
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
        { label: panels.bottom ? "Ocultar painel inferior" : "Mostrar painel inferior", action: () => togglePanel("bottom") },
        "sep",
        { label: viewportFocus ? "Sair do foco do viewport" : "Expandir viewport", action: toggleViewportFocus },
        { label: "Restaurar layout padrão", action: resetLayout },
      ],
    },
    {
      id: "ajuda",
      label: "Ajuda",
      items: [
        { label: "Atalhos do editor", action: () => setDialog("shortcuts") },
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
    <div className={`re-studio${compact ? " is-compact" : ""}${viewportFocus ? " is-focus" : ""}`}>
      <input ref={importRef} type="file" accept=".json,application/json" className="visually-hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) importProject(file); event.target.value = ""; }} />
      <input ref={modelInputRef} type="file" multiple accept=".fbx,.obj,.dae,.gltf,.glb,.stl,.mtl,.bin,model/gltf-binary,model/gltf+json,image/*" className="visually-hidden" onChange={(event) => { const files = Array.from(event.target.files ?? []); if (files.length > 0) setModelFiles(files); event.target.value = ""; }} />
      <input id="skybox-file-input" ref={skyboxInputRef} type="file" multiple accept=".fbx,.obj,.dae,.gltf,.glb,.stl,.mtl,.bin,model/gltf-binary,model/gltf+json" className="visually-hidden" onChange={(event) => { const files = Array.from(event.target.files ?? []); const current = engine(); if (files.length > 0 && current) void current.importSkybox(files).then(refresh); event.target.value = ""; }} />

      <header className="re-studio__bar">
        <div className="re-studio__brand" title="Pixel Engine">
          <span>PE</span>
        </div>
        <nav className="re-menubar" aria-label="Menu principal">
          {menus.map((menu) => (
            <div key={menu.id} className="re-menu-wrap">
              <button type="button" className={`re-menubar__btn${menuOpen === menu.id ? " is-open" : ""}`} onClick={() => setMenuOpen((current) => (current === menu.id ? null : menu.id))} onMouseEnter={() => menuOpen && setMenuOpen(menu.id)}>
                {menu.label}
              </button>
              {menuOpen === menu.id ? (
                <div className="re-dropdown">
                  {menu.items.map((item, index) => item === "sep" ? <div key={`sep-${index}`} className="re-dropdown__sep" /> : (
                    <button key={`${item.label}-${index}`} type="button" className={`re-dropdown__item${item.danger ? " is-danger" : ""}`} disabled={item.disabled} onClick={() => { item.action(); setMenuOpen(null); }}>
                      <span>{item.label}</span>{item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </nav>

        <div className="re-studio__project" title={engine()?.getProjectName() ?? project.name}>
          <IconCube size={14} />
          <span>{engine()?.getProjectName() ?? project.name}</span>
          <i />
          <span className="re-studio__scene">{scenes.find((scene) => scene.id === engine()?.getActiveSceneId())?.name ?? "Cena"}</span>
        </div>

        <div className="re-workspaces" role="tablist" aria-label="Áreas de trabalho">
          <button type="button" role="tab" aria-selected={workspace === "3d" && workspaceView === "scene"} className={workspace === "3d" && workspaceView === "scene" ? "is-active" : ""} onClick={() => { setAddOpen(false); setWorkspaceView("scene"); engine()?.setWorkspace("3d"); refresh(); }}><IconCube size={14} /> 3D</button>
          <button type="button" role="tab" aria-selected={workspace === "2d" && workspaceView === "scene"} className={workspace === "2d" && workspaceView === "scene" ? "is-active" : ""} onClick={() => { setAddOpen(false); setWorkspaceView("scene"); engine()?.setWorkspace("2d"); refresh(); }}><IconGrid size={14} /> 2D</button>
          <button type="button" role="tab" aria-selected={workspaceView === "script"} className={workspaceView === "script" ? "is-active" : ""} onClick={() => { setAddOpen(false); setWorkspaceView("script"); }}><IconCode size={14} /> Scripts</button>
        </div>

        <div className="re-transport" role="group" aria-label="Execução">
          <button type="button" className={`re-transport__btn re-transport__btn--play${playing && !paused ? " is-active" : ""}`} onClick={() => { setAddOpen(false); engine()?.play(); }} title="Executar (F5)" aria-label="Executar"><IconPlay size={15} /></button>
          <button type="button" className={`re-transport__btn${paused ? " is-active" : ""}`} onClick={() => { engine()?.togglePause(); refresh(); }} disabled={!playing} title="Pausar" aria-label="Pausar"><IconPause size={14} /></button>
          <button type="button" className="re-transport__btn" onClick={() => { engine()?.stop(); refresh(); }} disabled={!playing} title="Parar" aria-label="Parar"><IconStop size={13} /></button>
        </div>

        <button
          type="button"
          className={`re-collab-trigger${collab.session ? " is-live" : ""}`}
          onClick={() => setCollabOpen(true)}
          title="Colaboração em tempo real (até 5 pessoas)"
        >
          <IconUsers size={14} />
          <span>Colaborar</span>
          {collab.session ? <em>{collab.session.members.length}</em> : null}
        </button>

        <div className="re-studio__tools">
          <button type="button" className={`re-icon-btn${panels.left ? " is-active" : ""}`} onClick={() => togglePanel("left")} title="Painel Cena/Recursos" aria-label="Painel Cena e Recursos"><IconPanelLeft size={17} /></button>
          <button type="button" className={`re-icon-btn${panels.bottom ? " is-active" : ""}`} onClick={() => togglePanel("bottom")} title="Painel inferior" aria-label="Painel inferior"><IconPanelBottom size={17} /></button>
          <button type="button" className={`re-icon-btn${panels.right ? " is-active" : ""}`} onClick={() => togglePanel("right")} title="Inspetor" aria-label="Inspetor"><IconPanelRight size={17} /></button>
          <button type="button" className="re-icon-btn re-icon-btn--close" onClick={exitStudio} title="Fechar projeto" aria-label="Fechar projeto"><IconClose size={17} /></button>
        </div>
      </header>

      {compact && (panels.left || panels.right || panels.bottom) ? <div className="re-scrim" onClick={() => setPanels({ left: false, right: false, bottom: false })} /> : null}

      <div className={`re-studio__main${workspaceView === "script" ? " is-hidden" : ""}`} style={{ gridTemplateColumns: compact ? "minmax(0,1fr)" : `${panels.left ? leftWidth : 0}px minmax(0,1fr) ${panels.right ? rightWidth : 0}px` }}>
        {panels.left ? (
          <aside className="re-dock re-dock--left" style={{ gridColumn: compact ? 1 : undefined }}>
            <div className="re-dock__pane re-dock__pane--scene" style={{ height: `${splitRatio * 100}%`, flex: "0 0 auto" }}>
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
                  onImport={() => modelInputRef.current?.click()}
                  onGroup={groupSelection}
                  onAddFolder={() => { engine()?.addFolder(); refresh(); }}
                  onRename={renameNodeById}
                  onDelete={deleteNodeById}
                  onMoveNodes={moveNodes}
                  workspace={workspace}
                />
              ) : <div className="re-dock__loading">Carregando cena…</div>}
            </div>
            <div className="re-splitter re-splitter--h" onPointerDown={beginSplitResize} />
            <div className="re-dock__pane re-dock__pane--assets">
              <FileExplorer
                engine={engine()}
                onRefresh={refresh}
                onNotify={notify}
                onModelFiles={(files) => setModelFiles(files)}
                onOpenAnimation={() => openBottom("animacao")}
              />
            </div>
            <div className="re-splitter re-splitter--v is-right-edge" onPointerDown={(event) => beginPanelResize("left", event)} />
          </aside>
        ) : null}

        <section className="re-center">
          <div className="re-scenetabs">
            <div className="re-scenetabs__list">
              {scenes.map((scene) => (
                <button key={scene.id} type="button" className={`re-scenetab${scene.id === engine()?.getActiveSceneId() ? " is-active" : ""}`} onClick={() => { engine()?.setScene(scene.id); const root = engine()?.getTree()[0]; if (root) setExpanded((prev) => new Set(prev).add(root.id)); refresh(); }}>
                  <IconCube size={12} />{scene.name}
                </button>
              ))}
              {!playing ? <button type="button" className="re-scenetab re-scenetab--add" onClick={() => { engine()?.createScene(workspace); const root = engine()?.getTree()[0]; if (root) setExpanded((prev) => new Set(prev).add(root.id)); refresh(); }} aria-label="Nova cena" title="Nova cena"><IconPlus size={12} /></button> : null}
            </div>
            <div className="re-scenetabs__right">
              {!playing ? <SelectBox
                className="re-camera-select"
                value={engine()?.getActiveCameraId() ?? ""}
                onChange={(next) => { engine()?.setActiveCamera(next || null); refresh(); }}
                ariaLabel="Câmera ativa"
                options={[{ value: "", label: "Nenhuma câmera" }, ...cameras.map((camera) => ({ value: camera.id, label: camera.name }))]}
              /> : null}
              <button type="button" className={`re-icon-btn${viewportFocus ? " is-active" : ""}`} onClick={toggleViewportFocus} title={viewportFocus ? "Sair do foco (Esc)" : "Expandir viewport"} aria-label="Expandir viewport">
                {viewportFocus ? <IconCollapse size={15} /> : <IconExpand size={15} />}
              </button>
            </div>
          </div>

          <div className={`re-viewport${dropActive ? " is-drop" : ""}`} onDragOver={(event) => { event.preventDefault(); setDropActive(true); }} onDragLeave={() => setDropActive(false)} onDrop={handleViewportDrop}>
            {!playing ? <div className="re-rail">
              <button type="button" className={tool === "select" ? "is-active" : ""} onClick={() => changeTool("select")} title="Selecionar (Q)" aria-label="Selecionar"><IconCursor size={16} /></button>
              <button type="button" className={tool === "translate" ? "is-active" : ""} onClick={() => changeTool("translate")} title="Mover (W)" aria-label="Mover"><IconMove size={16} /></button>
              <button type="button" className={tool === "rotate" ? "is-active" : ""} onClick={() => changeTool("rotate")} title="Girar (E)" aria-label="Girar"><IconRotate size={16} /></button>
              <button type="button" className={tool === "scale" ? "is-active" : ""} onClick={() => changeTool("scale")} title="Escalar (R)" aria-label="Escalar"><IconScale size={16} /></button>
              <span className="re-rail__sep" />
              <button type="button" className={sceneSettings?.gridVisible ? "is-active" : ""} onClick={toggleGrid} title="Grade" aria-label="Grade"><IconGrid size={16} /></button>
              <button type="button" className={snap ? "is-active" : ""} onClick={() => { const next = !snap; setSnap(next); engine()?.setSnap(next, 0.1); }} title="Encaixar na grade" aria-label="Encaixar na grade"><IconMagnet size={16} /></button>
              <button type="button" className={wireframe ? "is-active" : ""} onClick={toggleWireframe} title="Wireframe" aria-label="Wireframe"><IconLayers size={16} /></button>
              <button type="button" className={sceneSettings?.cameraPreview ? "is-active" : ""} onClick={toggleCameraPreview} title="Câmera do jogo" aria-label="Câmera do jogo"><IconCamera size={16} /></button>
              <button type="button" onClick={() => engine()?.frameSelected()} title="Enquadrar (F)" aria-label="Enquadrar"><IconFrame size={16} /></button>
              <span className="re-rail__sep" />
              <button type="button" onClick={() => openBottom("terreno")} title="Ferramenta de terreno" aria-label="Ferramenta de terreno"><IconLayers size={16} /></button>
              <button type="button" onClick={() => openBottom("fisica")} title="Física" aria-label="Física"><IconBolt size={16} /></button>
              <button type="button" onClick={() => openBottom("animacao")} title="Animação" aria-label="Animação"><IconFilm size={16} /></button>
              <button type="button" onClick={() => openBottom("console")} title="Console" aria-label="Console"><IconTerminal size={16} /></button>
            </div> : null}

            <div className="re-viewport__stage">
              <canvas ref={canvasRef} className="re-viewport__canvas" />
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
              {!playing ? <div className="re-viewport__hint">{workspace === "2d" ? "Arraste para mover · Scroll para zoom · Clique para selecionar" : "Arraste para orbitar · Scroll para zoom · Clique para selecionar"}</div> : null}
              {playing && !paused && workspace === "3d" ? <div className="re-viewport__hint">WASD mover · Espaço pular · Shift correr · Arraste para olhar</div> : null}
              {playing ? <div className="re-viewport__badge"><i />{paused ? "Pausado" : "Executando"}</div> : null}
              <div className="re-viewport__stats">
                <span><b>{stats?.fps ?? 0}</b> FPS</span>
                <span><b>{(stats?.triangles ?? 0).toLocaleString("pt-BR")}</b> tris</span>
                <span><b>{stats?.drawCalls ?? 0}</b> draws</span>
                <span><b>{stats?.nodes ?? 0}</b> nós</span>
              </div>
              {!playing ? <div className="re-axis" aria-hidden="true">
                <svg viewBox="0 0 76 76">
                  <g strokeWidth="1.6">
                    <line x1="38" y1="40" x2="38" y2="12" stroke="#48d597" />
                    <line x1="38" y1="40" x2="66" y2="52" stroke="#ff6b6b" />
                    <line x1="38" y1="40" x2="14" y2="56" stroke="#5b9dff" />
                  </g>
                  <circle cx="38" cy="40" r="2.4" fill="#cbd5e1" />
                  <text x="38" y="9" textAnchor="middle" fill="#48d597" fontSize="9" fontWeight="600">Y</text>
                  <text x="69" y="60" textAnchor="middle" fill="#ff6b6b" fontSize="9" fontWeight="600">X</text>
                  <text x="10" y="64" textAnchor="middle" fill="#5b9dff" fontSize="9" fontWeight="600">Z</text>
                </svg>
              </div> : null}
              {!playing ? <div className="re-viewport__add">
                <button type="button" className="re-btn re-btn--primary" aria-expanded={addOpen} onClick={() => setAddOpen((value) => !value)}><IconPlus size={14} /> Adicionar</button>
                {addOpen ? (
                  <div className="re-dropdown re-dropdown--down">
                    <div className="re-dropdown__label">{workspace === "2d" ? "Elementos 2D" : "Geometria 3D"}</div>
                    {workspace === "2d" ? UI_RESOURCES.map((resource) => (
                      <button key={resource.kind} type="button" className="re-dropdown__item" onClick={() => { addFromPanel(resource.kind); setAddOpen(false); }}><span>{resource.label}</span><small>2D</small></button>
                    )) : ADD_ITEMS.map((item) => (
                      <button key={item.primitive} type="button" className="re-dropdown__item" onClick={() => { addMesh(item.primitive); setAddOpen(false); }}><span>{item.label}</span></button>
                    ))}
                    {(engine()?.getAssets().models ?? []).length > 0 ? (
                      <>
                        <div className="re-dropdown__sep" />
                        <div className="re-dropdown__label">Modelos importados</div>
                        {(engine()?.getAssets().models ?? []).map((model) => (
                          <button key={model.id} type="button" className="re-dropdown__item" onClick={() => { engine()?.addModelNode(model.id); setAddOpen(false); refresh(); }}><span>{model.name}</span><small>Modelo</small></button>
                        ))}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div> : null}
            </div>
          </div>
        </section>

        {panels.right ? (
          <aside className="re-dock re-dock--right">
            <div className="re-dock__pane">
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
            </div>
            <div className="re-splitter re-splitter--v" onPointerDown={(event) => beginPanelResize("right", event)} />
          </aside>
        ) : null}
      </div>

      {workspaceView === "script" ? (
        <div className="re-script-workspace">
          <ScriptsPanel engine={engine()} selection={selection} onRefresh={refresh} onNotify={notify} full />
        </div>
      ) : null}

      <StudioDock
        open={panels.bottom && workspaceView === "scene"}
        status={status}
        tone={tone}
        tab={dockTab}
        tabs={BOTTOM_TABS}
        onTab={(next) => {
          if (panels.bottom && next === dockTab) setPanels((current) => ({ ...current, bottom: false }));
          else { setDockTab(next); setPanels((current) => ({ ...current, bottom: true })); }
        }}
        onClose={() => togglePanel("bottom")}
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
        height={bottomHeight}
        hidden={workspaceView === "script"}
        onResizeStart={beginBottomResize}
      />

      <footer className="re-statusbar">
        <div className="re-statusbar__left">
          <span className={`re-statusbar__dot is-${tone}`} />
          <span>{status}</span>
          <span className="re-statusbar__sep" />
          <span>{workspace.toUpperCase()}</span>
          <span className="re-statusbar__sep" />
          <span>{tool === "select" ? "Selecionar" : tool === "translate" ? "Mover" : tool === "rotate" ? "Girar" : "Escalar"}</span>
          <span className="re-statusbar__sep" />
          <span>{selection?.kind === "node" ? selection.name : selection?.kind === "asset" ? selection.name : "Nada selecionado"}</span>
          <span className="re-statusbar__sep" />
          <span className={`re-statusbar__save is-${saveState.status}`} title={saveState.error ?? "Estado do salvamento"}>
            {saveState.status === "saving"
              ? "Salvando…"
              : saveState.status === "error"
                ? "Falha ao salvar"
                : saveState.status === "idle"
                  ? "Editando"
                  : `Salvo${saveState.at ? ` ${new Date(saveState.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}`}
          </span>
          {collab.session ? (
            <button type="button" className="re-statusbar__collab" onClick={() => setCollabOpen(true)} title="Abrir colaboração">
              <i className={`is-${collab.status}`} />
              {collab.session.members.filter((member) => member.online).length}/{collab.session.members.length} online
            </button>
          ) : null}
        </div>
        <div className="re-statusbar__right">
          <span>{stats?.fps ?? 0} FPS</span>
          <span>{stats?.cpuMs ?? 0} ms</span>
          <span title={rendererInfo ? `${rendererInfo.vendor} · ${rendererInfo.version}` : "WebGL 2"}>{rendererName}</span>
          <span className="re-statusbar__version">Pixel Engine 2.0</span>
        </div>
      </footer>

      {menuOpen || addOpen ? <div className="re-menu-scrim" onClick={() => { setMenuOpen(null); setAddOpen(false); }} /> : null}

      {dialog ? (
        <div className="re-modal-scrim" onClick={() => setDialog(null)}>
          <div className={`re-dialog${dialog === "settings" || dialog === "mcp" ? " re-dialog--wide" : ""}`} onClick={(event) => event.stopPropagation()}>
            <header className="re-dialog__head">
              <div>
                <span className="re-eyebrow">{dialog === "settings" ? "Projeto" : dialog === "scenes" ? "Cenas" : dialog === "mcp" ? "Integrações" : "Editor"}</span>
                <h2>{dialog === "shortcuts" ? "Atalhos" : dialog === "about" ? "Sobre o Pixel Engine" : dialog === "scenes" ? "Gerenciar cenas" : dialog === "recovery" ? "Recuperar alterações" : dialog === "mcp" ? "Servidores MCP" : "Configurações do projeto"}</h2>
              </div>
              <button type="button" className="re-icon-btn" onClick={() => setDialog(null)} aria-label="Fechar"><IconClose size={16} /></button>
            </header>
            <div className="re-dialog__body">
              {dialog === "shortcuts" ? (
                <div className="re-shortcuts">
                  {[
                    ["Q / W / E / R", "Selecionar, mover, girar e escalar"],
                    ["Ctrl + Z", "Desfazer"],
                    ["Ctrl + Shift + Z", "Refazer"],
                    ["Ctrl + D", "Duplicar seleção"],
                    ["Ctrl + G", "Agrupar seleção"],
                    ["Delete", "Excluir seleção"],
                    ["Espaço", "Executar ou pausar"],
                    ["F", "Focar seleção"],
                    ["F5", "Executar cena"],
                    ["W A S D", "Mover o jogador (no play)"],
                    ["Espaço", "Pular (no play)"],
                    ["Shift", "Correr (no play)"],
                    ["Arrastar mouse", "Olhar ao redor (no play)"],
                    ["Ctrl + S", "Salvar projeto"],
                  ].map(([keys, description]) => <div key={`${keys}-${description}`} className="re-shortcut"><kbd>{keys}</kbd><span>{description}</span></div>)}
                </div>
              ) : dialog === "about" ? (
                <div className="re-about-dialog">
                  <p>Engine 2D e 3D com cenas reais, grafo de nós, materiais PBR/Toon/Unlit/Shader, texturas, luzes e sombras, física cannon-es/planck, terreno esculpível, animação por keyframes, câmeras, scripts e biblioteca única de recursos.</p>
                  <div className="re-about-dialog__meta"><span>Versão 2.0</span><span>{rendererName}</span><span>Three.js r187</span><span>React 19</span></div>
                </div>
              ) : dialog === "recovery" ? (
                <div className="re-recovery">
                  <p className="re-recovery__lead">O editor guarda versões automáticas a cada minuto e em cada salvamento manual. Restaurar substitui o estado atual.</p>
                  {snapshots.length === 0 ? (
                    <p className="re-recovery__empty">Nenhuma versão salva ainda. Faça uma edição ou salve o projeto.</p>
                  ) : (
                    <ul className="re-recovery__list">
                      {snapshots.map((snapshot) => (
                        <li key={snapshot.id}>
                          <div>
                            <strong>{new Date(snapshot.savedAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</strong>
                            <span>{snapshot.sceneName} · {snapshot.nodes} nós</span>
                          </div>
                          <button type="button" className="re-btn" onClick={() => void restoreSnapshot(snapshot.id)}>Restaurar</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : dialog === "mcp" ? (
                <McpPanel projectId={project.id} />
              ) : dialog === "settings" ? (
                <ProjectSettingsDialog engine={engine()} scene={sceneSettings} render={renderSettings} cover={coverPreview} onRefresh={refresh} onImportSkybox={() => skyboxInputRef.current?.click()} onCaptureCover={() => { const data = engine()?.captureThumbnail(); if (data) { setCoverPreview(data); onThumbnail?.(data); notify("Capa atualizada"); } }} onClose={() => setDialog(null)} />
              ) : (
                <SceneManagerPanel engine={engine()} onRefresh={refresh} onNotify={notify} />
              )}
            </div>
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
            notify(`${model.format} importado`);
            requestAnimationFrame(refresh);
          }}
        />
        </Suspense>
      ) : null}

      <CollabPanel
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        session={collab.session}
        status={collab.status}
        role={collab.role}
        error={collab.error}
        chat={collab.chat}
        busy={collab.busy}
        profileName={collab.profileName}
        onProfileName={collab.setProfileName}
        onStart={() => void collab.start()}
        onStop={() => void collab.stop()}
        onKick={(id) => void collab.kick(id)}
        onRole={(id, next) => void collab.changeRole(id, next)}
        onTransfer={(id) => void collab.transfer(id)}
        onChat={collab.sendChat}
        onClearError={collab.clearError}
      />

      {exportOpen ? <ExportDialog project={engine()?.getProjectData() ?? null} onClose={() => setExportOpen(false)} /> : null}

      {toast ? <div className="re-toast" role="status"><IconBolt size={14} />{toast}</div> : null}

      <div className="re-studio__watermark" aria-hidden="true">
        <IconBug size={11} /> <span>Pixel Engine 2 · Studio</span>
      </div>
    </div>
  );
}
