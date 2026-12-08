import { useMemo, useRef, useState, type ReactNode } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { AnimationClip, AssetFolder, AssetFolderKind, AssetKind, SceneData } from "../../engine/pro/types";
import {
  IconBolt,
  IconChevronDown,
  IconChevronRight,
  IconCode,
  IconCube,
  IconEdit,
  IconFilm,
  IconFolder,
  IconFolderOpen,
  IconImage,
  IconMusic,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
} from "../icons";

type ExplorerKind = AssetFolderKind;

interface Category {
  kind: ExplorerKind;
  label: string;
  icon: ReactNode;
  accept?: string;
}

const CATEGORIES: Category[] = [
  { kind: "scripts", label: "Scripts", icon: <IconCode size={15} /> },
  { kind: "models", label: "Models", icon: <IconCube size={15} />, accept: ".glb,.gltf,.fbx,.obj,.dae,.stl,.mtl,.bin" },
  { kind: "materials", label: "Materials", icon: <IconBolt size={15} /> },
  { kind: "textures", label: "Textures", icon: <IconImage size={15} />, accept: "image/*" },
  { kind: "scenes", label: "Scenes", icon: <IconCube size={15} /> },
  { kind: "audio", label: "Audio", icon: <IconMusic size={15} />, accept: "audio/*" },
  { kind: "animations", label: "Animations", icon: <IconFilm size={15} /> },
];

interface ExplorerItem {
  type: "asset" | "scene" | "animation";
  id: string;
  name: string;
  kind?: AssetKind;
  meta: string;
  preview?: string;
  folderId: string | null;
}

interface SelectionState {
  type: "category" | "folder" | "asset" | "scene" | "animation";
  kind: ExplorerKind;
  id: string;
}

interface FileExplorerProps {
  engine: GameEngine | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
  onModelFiles: (files: File[]) => void;
  onOpenAnimation?: (clipId: string) => void;
  initialKind?: ExplorerKind;
}

const KIND_LABEL: Record<ExplorerKind, string> = {
  scripts: "Scripts",
  models: "Models",
  materials: "Materials",
  shaders: "Shaders",
  textures: "Textures",
  scenes: "Scenes",
  audio: "Audio",
  animations: "Animations",
};

function assetItems(engine: GameEngine, kind: ExplorerKind): ExplorerItem[] {
  if (kind === "scenes") {
    const scenes = engine.getProjectData().scenes;
    return scenes.map((scene: SceneData) => ({
      type: "scene" as const,
      id: scene.id,
      name: scene.name,
      meta: `${scene.workspace.toUpperCase()} · ${scene.nodes.length} nós`,
      folderId: scene.folderId ?? null,
    }));
  }
  if (kind === "animations") {
    const clips = engine.getClips();
    return clips.map((clip: AnimationClip) => ({
      type: "animation" as const,
      id: clip.id,
      name: clip.name,
      meta: `${clip.duration.toFixed(2)}s · ${clip.tracks.length} faixas`,
      folderId: clip.folderId ?? null,
    }));
  }
  const assets = engine.getAssets();
  const list = assets[kind as AssetKind] as Array<{ id: string; name: string; folderId?: string | null; dataUrl?: string; width?: number; height?: number; kind?: string; format?: string; fileName?: string; compileError?: string | null }>;
  return list.map((asset) => ({
    type: "asset" as const,
    id: asset.id,
    name: asset.name,
    kind: kind as AssetKind,
    meta:
      kind === "textures"
        ? `${asset.width ?? 0}×${asset.height ?? 0}`
        : kind === "materials"
          ? asset.kind ?? "material"
          : kind === "models"
            ? asset.format ?? asset.fileName ?? "modelo"
            : kind === "scripts"
              ? asset.compileError ? "erro de script" : "script"
              : "áudio",
    preview: kind === "textures" ? asset.dataUrl : undefined,
    folderId: asset.folderId ?? null,
  }));
}

function itemIcon(item: ExplorerItem): ReactNode {
  if (item.type === "scene") return <IconCube size={16} />;
  if (item.type === "animation") return <IconFilm size={16} />;
  if (item.kind === "textures") return <IconImage size={16} />;
  if (item.kind === "models") return <IconCube size={16} />;
  if (item.kind === "audio") return <IconMusic size={16} />;
  if (item.kind === "materials") return <IconBolt size={16} />;
  return <IconCode size={16} />;
}

export function FileExplorer({ engine, onRefresh, onNotify, onModelFiles, onOpenAnimation, initialKind = "scripts" }: FileExplorerProps) {
  const [currentKind, setCurrentKind] = useState<ExplorerKind>(initialKind);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(CATEGORIES.map((category) => category.kind)));
  const [selected, setSelected] = useState<SelectionState | null>(null);
  const [filter, setFilter] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const data = engine?.getProjectData() ?? null;
  const folders = data?.assets.folders ?? [];
  const currentCategory = CATEGORIES.find((category) => category.kind === currentKind) ?? CATEGORIES[0];
  const currentFolder = currentFolderId ? folders.find((folder) => folder.id === currentFolderId) : null;
  const items = useMemo(() => (engine ? assetItems(engine, currentKind).filter((item) => item.folderId === currentFolderId) : []), [engine, currentKind, currentFolderId, data]);
  const term = filter.trim().toLowerCase();
  const visibleItems = term ? items.filter((item) => item.name.toLowerCase().includes(term)) : items;

  const childFolders = (kind: ExplorerKind, parentId: string | null) => folders.filter((folder) => folder.kind === kind && folder.parentId === parentId);
  const toggleFolder = (id: string) => setExpanded((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const refresh = () => onRefresh();
  const selectCategory = (kind: ExplorerKind) => {
    setCurrentKind(kind);
    setCurrentFolderId(null);
    setSelected({ type: "category", kind, id: kind });
  };
  const selectFolder = (folder: AssetFolder) => {
    setCurrentKind(folder.kind);
    setCurrentFolderId(folder.id);
    setSelected({ type: "folder", kind: folder.kind, id: folder.id });
  };

  const createFolder = () => {
    if (!engine) return;
    const name = window.prompt("Nome da nova pasta", "Nova Pasta");
    if (!name?.trim()) return;
    const id = engine.createAssetFolder(currentKind, currentFolderId, name.trim());
    setExpanded((current) => new Set(current).add(currentFolderId ?? currentKind).add(id));
    setCurrentFolderId(id);
    refresh();
  };

  const createItem = () => {
    if (!engine) return;
    if (currentKind === "models" || currentKind === "audio") { importRef.current?.click(); return; }
    let id: string | null = null;
    if (currentKind === "scripts") {
      id = engine.createScript("script.js");
      engine.moveAssetToFolder("scripts", id, currentFolderId);
    } else if (currentKind === "materials") {
      id = engine.createMaterial();
      engine.moveAssetToFolder("materials", id, currentFolderId);
    } else if (currentKind === "textures") {
      id = engine.createTextureProcedural("checker", "#8ec9ff", "#3d5fa8", 256, "Textura");
      engine.moveAssetToFolder("textures", id, currentFolderId);
    } else if (currentKind === "shaders") {
      id = engine.createShader();
      engine.moveAssetToFolder("shaders", id, currentFolderId);
    } else if (currentKind === "scenes") {
      engine.createScene(engine.getWorkspace());
      const active = engine.getActiveSceneId();
      engine.moveSceneToFolder(active, currentFolderId);
      id = active;
    } else if (currentKind === "animations") {
      id = engine.createClip("Animação", currentFolderId);
    }
    if (id) setSelected({ type: currentKind === "scenes" ? "scene" : currentKind === "animations" ? "animation" : "asset", kind: currentKind, id });
    refresh();
  };

  const importFiles = async (files: File[]) => {
    if (!engine || files.length === 0) return;
    if (currentKind === "models") { onModelFiles(files); return; }
    if (currentKind === "textures") {
      for (const file of files) await engine.importTexture(file);
      const created = engine.getAssets().textures.slice(-files.length);
      created.forEach((asset) => engine.moveAssetToFolder("textures", asset.id, currentFolderId));
    } else if (currentKind === "audio") {
      for (const file of files) await engine.importAudio(file);
      const created = engine.getAssets().audio.slice(-files.length);
      created.forEach((asset) => engine.moveAssetToFolder("audio", asset.id, currentFolderId));
    } else if (currentKind === "scripts") {
      for (const file of files) {
        const code = await file.text();
        const id = engine.createScript(file.name, code);
        engine.moveAssetToFolder("scripts", id, currentFolderId);
      }
    }
    onNotify(`${files.length} arquivo(s) importado(s)`);
    refresh();
  };

  const renameSelected = () => {
    if (!engine || !selected) return;
    if (selected.type === "category") return;
    if (selected.type === "folder") {
      const folder = folders.find((item) => item.id === selected.id);
      const name = window.prompt("Nome da pasta", folder?.name ?? "");
      if (name?.trim()) { engine.renameAssetFolder(selected.id, name.trim()); refresh(); }
      return;
    }
    if (selected.type === "asset" && selected.kind) {
      const asset = engine.getAsset<{ name: string }>(selected.kind as AssetKind, selected.id);
      const name = window.prompt("Nome do recurso", asset?.name ?? "");
      if (!name?.trim()) return;
      const patch = { name: name.trim() };
      if (selected.kind === "scripts") engine.updateScriptAsset(selected.id, patch);
      else if (selected.kind === "materials") engine.updateMaterialAsset(selected.id, patch);
      else if (selected.kind === "textures") engine.updateTextureAsset(selected.id, patch);
      else if (selected.kind === "shaders") engine.updateShaderAsset(selected.id, patch);
      refresh();
    } else if (selected.type === "scene") {
      const scene = data?.scenes.find((item) => item.id === selected.id);
      const name = window.prompt("Nome da cena", scene?.name ?? "");
      if (name?.trim()) { engine.renameScene(selected.id, name.trim()); refresh(); }
    } else if (selected.type === "animation") {
      const clip = engine.getClips().find((item) => item.id === selected.id);
      const name = window.prompt("Nome da animação", clip?.name ?? "");
      if (name?.trim()) { engine.updateClip(selected.id, { name: name.trim() }); refresh(); }
    }
  };

  const deleteSelected = () => {
    if (!engine || !selected || selected.type === "category") return;
    if (!window.confirm("Excluir o item selecionado? Esta ação pode ser desfeita com Ctrl+Z.")) return;
    if (selected.type === "folder") {
      engine.deleteAssetFolder(selected.id);
      if (currentFolderId === selected.id) setCurrentFolderId(null);
    } else if (selected.type === "scene") {
      engine.deleteScene(selected.id);
    } else if (selected.type === "animation") {
      engine.deleteClip(selected.id);
    } else if (selected.kind) {
      if (selected.kind === "scripts") engine.deleteScript(selected.id);
      else if (selected.kind === "materials") engine.deleteMaterial(selected.id);
      else if (selected.kind === "textures") engine.deleteTexture(selected.id);
      else if (selected.kind === "shaders") engine.deleteShader(selected.id);
      else if (selected.kind === "models") engine.deleteModel(selected.id);
      else if (selected.kind === "audio") engine.deleteAudioAsset(selected.id);
    }
    setSelected(null);
    refresh();
  };

  const openItem = (item: ExplorerItem) => {
    if (!engine) return;
    setSelected({ type: item.type, kind: currentKind, id: item.id });
    if (item.type === "asset" && item.kind) engine.selectAsset(item.kind, item.id);
    else if (item.type === "scene") engine.setScene(item.id);
    else if (item.type === "animation") onOpenAnimation?.(item.id);
    refresh();
  };

  const movePayload = (payload: { type: string; kind?: ExplorerKind; id: string }, targetFolderId: string | null, targetKind: ExplorerKind) => {
    if (!engine) return;
    if (payload.type === "folder") {
      const folder = folders.find((item) => item.id === payload.id);
      if (folder && folder.kind === targetKind) engine.moveAssetFolder(payload.id, targetFolderId);
    } else if (payload.type === "scene") {
      if (targetKind === "scenes") engine.moveSceneToFolder(payload.id, targetFolderId);
    } else if (payload.type === "animation") {
      if (targetKind === "animations") engine.moveClipToFolder(payload.id, targetFolderId);
    } else if (payload.type === "asset" && payload.kind && payload.kind === targetKind) {
      engine.moveAssetToFolder(payload.kind as AssetKind, payload.id, targetFolderId);
    }
    refresh();
  };

  const handleDrop = (event: React.DragEvent, targetFolderId: string | null, targetKind: ExplorerKind) => {
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    try {
      const raw = event.dataTransfer.getData("application/x-pixel-explorer");
      if (!raw) return;
      movePayload(JSON.parse(raw) as { type: string; kind?: ExplorerKind; id: string }, targetFolderId, targetKind);
    } catch { /* ignore invalid drag */ }
  };

  const dragProps = (payload: SelectionState) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.setData("application/x-pixel-explorer", JSON.stringify(payload));
      if (payload.type === "asset") {
        event.dataTransfer.setData("application/x-pixel-asset", JSON.stringify({ kind: payload.kind, id: payload.id }));
      }
      event.dataTransfer.effectAllowed = "move";
    },
  });

  const renderFolder = (folder: AssetFolder, depth: number): ReactNode => {
    const isOpen = expanded.has(folder.id);
    const count = childFolders(folder.kind, folder.id).length;
    return (
      <div key={folder.id}>
        <div
          className={`explorer-tree__row${currentFolderId === folder.id ? " is-active" : ""}${selected?.type === "folder" && selected.id === folder.id ? " is-selected" : ""}${dropTarget === folder.id ? " is-drop" : ""}`}
          style={{ paddingLeft: 10 + depth * 13 }}
          onClick={() => selectFolder(folder)}
          onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); setDropTarget(folder.id); }}
          onDragLeave={() => setDropTarget((value) => (value === folder.id ? null : value))}
          onDrop={(event) => handleDrop(event, folder.id, folder.kind)}
          {...dragProps({ type: "folder", kind: folder.kind, id: folder.id })}
        >
          <button type="button" className="explorer-tree__chevron" onClick={(event) => { event.stopPropagation(); toggleFolder(folder.id); }} aria-label={isOpen ? "Recolher" : "Expandir"}>
            {count ? (isOpen ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />) : null}
          </button>
          {isOpen ? <IconFolderOpen size={14} /> : <IconFolder size={14} />}
          <span>{folder.name}</span>
        </div>
        {isOpen ? childFolders(folder.kind, folder.id).map((child) => renderFolder(child, depth + 1)) : null}
      </div>
    );
  };

  const accept = currentCategory.accept;
  return (
    <div className="explorer">
      <aside className="explorer__tree">
        <div className="explorer__tree-head"><span>Explorador</span><button type="button" onClick={() => setExpanded(new Set(CATEGORIES.map((category) => category.kind)))} title="Expandir tudo"><IconChevronDown size={13} /></button></div>
        <div
          className={`explorer-tree__row explorer-tree__row--root${dropTarget === "root" ? " is-drop" : ""}`}
          onClick={() => { setCurrentFolderId(null); setSelected({ type: "category", kind: currentKind, id: "root" }); }}
          onDragOver={(event) => { event.preventDefault(); setDropTarget("root"); }}
          onDragLeave={() => setDropTarget((value) => (value === "root" ? null : value))}
          onDrop={(event) => handleDrop(event, null, currentKind)}
        >
          <IconFolder size={14} /><span>res://</span>
        </div>
        {CATEGORIES.map((category) => {
          const open = expanded.has(category.kind);
          const categoryFolders = childFolders(category.kind, null);
          return (
            <div key={category.kind}>
              <div
                className={`explorer-tree__row explorer-tree__row--category${currentKind === category.kind && !currentFolderId ? " is-active" : ""}${dropTarget === category.kind ? " is-drop" : ""}`}
                onClick={() => selectCategory(category.kind)}
                onDragOver={(event) => { event.preventDefault(); setDropTarget(category.kind); }}
                onDragLeave={() => setDropTarget((value) => (value === category.kind ? null : value))}
                onDrop={(event) => handleDrop(event, null, category.kind)}
              >
                <button type="button" className="explorer-tree__chevron" onClick={(event) => { event.stopPropagation(); toggleFolder(category.kind); }} aria-label={open ? "Recolher" : "Expandir"}>
                  {open ? <IconChevronDown size={12} /> : <IconChevronRight size={12} />}
                </button>
                {category.icon}
                <span>{category.label}</span>
              </div>
              {open ? categoryFolders.map((folder) => renderFolder(folder, 1)) : null}
            </div>
          );
        })}
      </aside>
      <section className="explorer__main">
        <header className="explorer__toolbar">
          <div className="explorer__breadcrumb">
            <button type="button" onClick={() => { setCurrentFolderId(null); setSelected({ type: "category", kind: currentKind, id: currentKind }); }}>res://</button>
            <IconChevronRight size={12} />
            <button type="button" onClick={() => { setCurrentFolderId(null); setSelected({ type: "category", kind: currentKind, id: currentKind }); }}>{KIND_LABEL[currentKind]}</button>
            {currentFolder ? <><IconChevronRight size={12} /><strong>{currentFolder.name}</strong></> : null}
          </div>
          <div className="explorer__actions">
            <button type="button" className="explorer__action" onClick={createFolder} title="Nova pasta"><IconFolder size={14} /> Pasta</button>
            <button type="button" className="explorer__action" onClick={createItem} title="Criar recurso"><IconPlus size={14} /> Criar</button>
            {accept ? <button type="button" className="explorer__action" onClick={() => importRef.current?.click()} title="Importar arquivo"><IconRefresh size={14} /> Importar</button> : null}
            <button type="button" className="explorer__action" onClick={renameSelected} disabled={!selected || selected.type === "category"} title="Renomear"><IconEdit size={14} /></button>
            <button type="button" className="explorer__action explorer__action--danger" onClick={deleteSelected} disabled={!selected || selected.type === "category"} title="Excluir"><IconTrash size={14} /></button>
            <button type="button" className={`explorer__view${view === "list" ? " is-active" : ""}`} onClick={() => setView((value) => (value === "grid" ? "list" : "grid"))} title="Alternar visualização">{view === "grid" ? "Grade" : "Lista"}</button>
          </div>
        </header>
        <div className="explorer__search"><IconSearch size={14} /><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Pesquisar em res://..." aria-label="Pesquisar recursos" /></div>
        <div className={`explorer__items explorer__items--${view}`}>
          {childFolders(currentKind, currentFolderId).map((folder) => (
            <button
              key={folder.id}
              type="button"
              className={`explorer-item explorer-item--folder${selected?.type === "folder" && selected.id === folder.id ? " is-selected" : ""}${dropTarget === folder.id ? " is-drop" : ""}`}
              onClick={() => selectFolder(folder)}
              onDoubleClick={() => setCurrentFolderId(folder.id)}
              onDragOver={(event) => { event.preventDefault(); setDropTarget(folder.id); }}
              onDragLeave={() => setDropTarget((value) => (value === folder.id ? null : value))}
              onDrop={(event) => handleDrop(event, folder.id, folder.kind)}
              {...dragProps({ type: "folder", kind: folder.kind, id: folder.id })}
            >
              <span className="explorer-item__thumb"><IconFolder size={24} /></span>
              <span className="explorer-item__name">{folder.name}</span>
              <span className="explorer-item__meta">Pasta</span>
            </button>
          ))}
          {visibleItems.map((item) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              className={`explorer-item${selected?.type === item.type && selected.id === item.id ? " is-selected" : ""}`}
              onClick={() => setSelected({ type: item.type, kind: currentKind, id: item.id })}
              onDoubleClick={() => openItem(item)}
              {...dragProps({ type: item.type, kind: currentKind, id: item.id })}
            >
              <span className={`explorer-item__thumb explorer-item__thumb--${item.kind ?? item.type}`}>{item.preview ? <img src={item.preview} alt={item.name} /> : itemIcon(item)}</span>
              <span className="explorer-item__name">{item.name}</span>
              <span className="explorer-item__meta">{item.meta}</span>
            </button>
          ))}
          {visibleItems.length === 0 && childFolders(currentKind, currentFolderId).length === 0 ? <p className="panel-empty">Nenhum recurso em {KIND_LABEL[currentKind]}{currentFolder ? ` / ${currentFolder.name}` : ""}. Use Criar, Importar ou arraste arquivos.</p> : null}
        </div>
        <footer className="explorer__status">{items.length} recursos · {childFolders(currentKind, currentFolderId).length} pastas · {folders.filter((folder) => folder.kind === currentKind).length} pastas no total</footer>
      </section>
      <input
        ref={importRef}
        type="file"
        multiple
        accept={accept}
        style={{ display: "none" }}
        onChange={(event) => { const files = Array.from(event.target.files ?? []); if (files.length) void importFiles(files); event.target.value = ""; }}
      />
    </div>
  );
}
