import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { GameEngine } from "../../engine/pro/GameEngine";
import {
  DEFAULT_BODY,
  DEFAULT_PLAYER,
  DEFAULT_TERRAIN,
  type MaterialAsset,
  type ModelAsset,
  type ShaderAsset,
  type TextureAsset,
} from "../../engine/pro/types";
import { TransformFields, type TransformPatch } from "./TransformFields";
import { SelectBox } from "./SelectBox";
import type { NodeViewSelection, StatsView, StudioSelection, TreeViewNode } from "./viewTypes";
import {
  IconBolt,
  IconCamera,
  IconChart,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconCube,
  IconCursor,
  IconDownload,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconGrid,
  IconImage,
  IconLayers,
  IconLock,
  IconMove,
  IconMusic,
  IconPlus,
  IconSearch,
  IconSun,
  IconTrash,
} from "../icons";
import { UI_RESOURCES } from "../../engine/pro/uiResources";

/* ---------------------------------------------------------- hierarchy */

function nodeIcon(node: TreeViewNode) {
  if (node.uiKind === "camera2d" || node.type === "camera") return <IconCamera size={15} />;
  if (node.uiKind === "tilemap") return <IconGrid size={15} />;
  if (node.uiKind === "sprite" || node.uiKind === "image" || node.uiKind === "animation2d" || node.type === "sprite") return <IconImage size={15} />;
  if (node.uiKind === "audio" || node.type === "audio") return <IconMusic size={15} />;
  if (node.uiKind) return <IconLayers size={15} />;
  if (node.type === "light") return <IconSun size={15} />;
  if (node.type === "mesh") return <IconCube size={15} />;
  return <IconFolder size={15} />;
}

function countNodes(node: TreeViewNode): number {
  return 1 + node.children.reduce((total, child) => total + countNodes(child), 0);
}

function matches(node: TreeViewNode, term: string): boolean {
  return !term || node.name.toLowerCase().includes(term) || node.children.some((child) => matches(child, term));
}

const NODE_DESCRIPTIONS: Record<string, string> = {
  mesh: "Primitivas 3D da cena",
  light: "Iluminação direcional ou pontual",
  camera: "Câmera de jogo",
  folder: "Organiza a hierarquia",
  group: "Agrupa os nós selecionados",
  particles: "Efeitos e partículas",
  audio: "Fonte de áudio",
};

function nodeKindIcon(kind: string): ReactNode {
  if (kind === "mesh") return <IconCube size={15} />;
  if (kind === "light") return <IconSun size={15} />;
  if (kind === "camera" || kind === "camera2d") return <IconCamera size={15} />;
  if (kind === "folder") return <IconFolder size={15} />;
  if (kind === "group" || kind === "panel" || kind === "container" || kind === "shape") return <IconLayers size={15} />;
  if (kind === "particles") return <IconBolt size={15} />;
  if (kind === "audio") return <IconMusic size={15} />;
  if (kind === "tilemap") return <IconGrid size={15} />;
  if (kind === "text" || kind === "textfield") return <IconEdit size={15} />;
  if (kind === "button") return <IconCursor size={15} />;
  if (kind === "progress") return <IconChart size={15} />;
  if (kind === "scrollbar" || kind === "slider") return <IconMove size={15} />;
  if (kind === "checkbox" || kind === "radio") return <IconCheck size={15} />;
  if (kind === "image" || kind === "sprite" || kind === "animation2d") return <IconImage size={15} />;
  return <IconPlus size={15} />;
}

function nodeKindDescription(kind: string): string {
  return NODE_DESCRIPTIONS[kind] ?? UI_RESOURCES.find((resource) => resource.kind === kind)?.description ?? "";
}

export function HierarchyPanel({
  tree,
  selectedId,
  selectedIds,
  expanded,
  onToggleExpand,
  onSelect,
  onToggleVisible,
  onClose,
  onAdd,
  onImport,
  onGroup,
  onAddFolder,
  onRename,
  onDelete,
  onMoveNodes,
  workspace,
}: {
  tree: TreeViewNode;
  selectedId: string | null;
  selectedIds: Set<string>;
  expanded: Set<string>;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onToggleVisible: (id: string, visible: boolean) => void;
  onClose: () => void;
  onAdd: (kind: "group" | "folder" | "mesh" | "light" | "camera" | "sprite" | "particles" | "audio" | import("../../engine/pro/types").UIKind) => void;
  onImport: () => void;
  onGroup: (ids: string[], asFolder: boolean) => void;
  onAddFolder: () => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
  onMoveNodes: (ids: string[], parentId: string) => void;
  workspace: "3d" | "2d";
}) {
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const term = filter.trim().toLowerCase();
  const options: Array<[string, string]> =
    workspace === "2d"
      ? [
          ...UI_RESOURCES.map((resource) => [resource.kind, resource.label] as [string, string]),
          ["folder", "Pasta"],
          ["group", "Grupo"],
          ["light", "Luz"],
          ["particles", "Partículas"],
          ["audio", "Áudio"],
        ]
      : [["mesh", "Malha"], ["light", "Luz"], ["camera", "Câmera"], ["folder", "Pasta"], ["group", "Grupo"], ["particles", "Partículas"], ["audio", "Áudio"]];
  const optionLabels = new Map(options);
  const optionGroups: Array<{ label: string; kinds: string[] }> = workspace === "2d"
    ? [
        { label: "Interface", kinds: UI_RESOURCES.map((resource) => resource.kind) },
        { label: "Cena", kinds: ["light", "particles", "audio"] },
        { label: "Organização", kinds: ["folder", "group"] },
      ]
    : [
        { label: "Cena 3D", kinds: ["mesh", "light", "camera"] },
        { label: "Efeitos", kinds: ["particles", "audio"] },
        { label: "Organização", kinds: ["folder", "group"] },
      ];

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    const update = () => {
      const button = addButtonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const gap = 6;
      const width = Math.min(300, window.innerWidth - margin * 2);
      const spaceBelow = window.innerHeight - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(420, openAbove ? spaceAbove : spaceBelow));
      const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
      setMenuStyle(openAbove
        ? { left, bottom: window.innerHeight - rect.top + gap, width, maxHeight }
        : { left, top: rect.bottom + gap, width, maxHeight });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || addButtonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectedList = Array.from(selectedIds);
  const canGroup = selectedList.some((id) => id !== tree.id);

  const collectIds = (node: TreeViewNode): string[] => [node.id, ...node.children.flatMap(collectIds)];
  const expandAll = () => { const ids = collectIds(tree); ids.forEach((id) => { if (!expanded.has(id)) onToggleExpand(id); }); };
  const collapseAll = () => { collectIds(tree).forEach((id) => { if (expanded.has(id)) onToggleExpand(id); }); };

  const renderNode = (node: TreeViewNode, depth: number): ReactNode => {
    if (!matches(node, term)) return null;
    const isOpen = term ? true : expanded.has(node.id);
    const canHost = node.type === "group" || node.type === "folder" || node.type === "root";
    return (
      <div key={node.id}>
        <div
          className={`tree-row${selectedId === node.id ? " is-selected" : ""}${selectedIds.has(node.id) ? " is-multi" : ""}${node.visible ? "" : " is-hidden"}${dropTarget === node.id ? " is-drop" : ""}`}
          style={{ paddingLeft: 8 + depth * 14 }}
          draggable={node.type !== "root"}
          onClick={(event) => onSelect(node.id, event.ctrlKey || event.metaKey)}
          onDoubleClick={() => { if (node.type !== "root") onRename(node.id); }}
          onDragStart={(event) => {
            const ids = selectedIds.has(node.id) ? Array.from(selectedIds) : [node.id];
            event.dataTransfer.setData("application/x-pixel-node", JSON.stringify(ids));
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(event) => {
            if (!canHost || node.id === tree.id) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setDropTarget(node.id);
          }}
          onDragLeave={() => setDropTarget((current) => (current === node.id ? null : current))}
          onDrop={(event) => {
            if (!canHost) return;
            event.preventDefault();
            event.stopPropagation();
            setDropTarget(null);
            try {
              const ids = JSON.parse(event.dataTransfer.getData("application/x-pixel-node")) as string[];
              if (Array.isArray(ids) && ids.length) {
                onMoveNodes(ids, node.id);
                if (!expanded.has(node.id)) onToggleExpand(node.id);
              }
            } catch { /* ignore invalid drag */ }
          }}
        >
          {node.expandable ? (
            <button type="button" className={`tree-row__chevron${isOpen ? " is-open" : ""}`} onClick={(event) => { event.stopPropagation(); onToggleExpand(node.id); }} aria-label={isOpen ? "Recolher" : "Expandir"}>
              <IconChevronRight size={13} />
            </button>
          ) : <span className="tree-row__chevron" />}
          <span className={`tree-row__icon tree-row__icon--${node.type}`}>{nodeIcon(node)}</span>
          <span className="tree-row__name">{node.name}</span>
          {node.type !== "root" ? <span className="tree-row__count">{node.children.length || ""}</span> : null}
          <button type="button" className="tree-row__eye" onClick={(event) => { event.stopPropagation(); onToggleVisible(node.id, !node.visible); }} aria-label={node.visible ? "Ocultar" : "Mostrar"}>
            {node.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
          </button>
        </div>
        {node.expandable && isOpen ? <div>{node.children.map((child) => renderNode(child, depth + 1))}</div> : null}
      </div>
    );
  };

  return (
    <section className="studio-panel hierarchy">
      <header className="studio-panel__header hierarchy__header">
        <div className="panel-tabs">
          <span className="panel-tab is-active">Cena</span>
        </div>
        <div className="hierarchy__header-actions">
          <button type="button" className="panel-collapse" onClick={onImport} aria-label="Importar modelo 3D" title="Importar modelo 3D"><IconDownload size={14} /></button>
          <button type="button" className="panel-collapse" onClick={onClose} aria-label="Recolher painel Cena" title="Recolher painel"><IconChevronRight size={15} /></button>
        </div>
      </header>
      <div className="hierarchy__toolbar">
        <span>Nós {workspace === "2d" ? "2D" : "3D"} ({countNodes(tree)})</span>
        <div className="hierarchy__toolbar-actions">
          <button type="button" className="hierarchy__icon" onClick={expandAll} title="Expandir tudo" aria-label="Expandir tudo"><IconChevronDown size={13} /></button>
          <button type="button" className="hierarchy__icon" onClick={collapseAll} title="Recolher tudo" aria-label="Recolher tudo"><IconChevronRight size={13} /></button>
          <button ref={addButtonRef} type="button" className="hierarchy__add" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-haspopup="menu"><IconPlus size={13} /> Nó</button>
        </div>
      </div>
      <div className="hierarchy__actions">
        <button type="button" className="hierarchy__action" onClick={() => onGroup(selectedList.length ? selectedList : selectedId ? [selectedId] : [], false)} disabled={!canGroup} title="Agrupar seleção (Ctrl+G)"><IconLayers size={13} /> Agrupar</button>
        <button type="button" className="hierarchy__action" onClick={onAddFolder} title="Criar pasta"><IconFolder size={13} /> Pasta</button>
        <button type="button" className="hierarchy__action" onClick={() => selectedId && onRename(selectedId)} disabled={!selectedId} title="Renomear seleção"><IconEdit size={13} /> Renomear</button>
        <button type="button" className="hierarchy__action hierarchy__action--danger" onClick={() => selectedId && onDelete(selectedId)} disabled={!selectedId || selectedId === tree.id} title="Excluir seleção"><IconTrash size={13} /></button>
      </div>
      <div className="hierarchy__filter">
        <IconSearch size={15} />
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filtrar nós..." aria-label="Filtrar nós" />
        {filter ? <button type="button" onClick={() => setFilter("")} aria-label="Limpar filtro"><IconClose size={12} /></button> : null}
      </div>
      <div className="hierarchy__tree">{renderNode(tree, 0)}</div>
      {open && menuStyle ? createPortal(
        <div ref={menuRef} className="menu-dropdown hierarchy__add-menu" role="menu" style={{ position: "fixed", left: menuStyle.left, top: menuStyle.top, bottom: menuStyle.bottom, width: menuStyle.width, maxHeight: menuStyle.maxHeight, overflowY: "auto", overscrollBehavior: "contain" }}>
          <div className="menu-dropdown__header">
            <span>Adicionar nó</span>
            <span className="menu-dropdown__badge">{workspace === "2d" ? "UI" : "3D"}</span>
          </div>
          {optionGroups.map((group) => (
            <div className="menu-dropdown__group" key={group.label}>
              <div className="menu-dropdown__section">{group.label}</div>
              {group.kinds.map((kind) => (
                <button key={kind} type="button" className="menu-dropdown__item menu-dropdown__item--rich" role="menuitem" onClick={() => { onAdd(kind as "group"); setOpen(false); }}>
                  <span className="menu-dropdown__icon">{nodeKindIcon(kind)}</span>
                  <span className="menu-dropdown__copy">
                    <span className="menu-dropdown__label">{optionLabels.get(kind)}</span>
                    <span className="menu-dropdown__desc">{nodeKindDescription(kind)}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>,
        document.body,
      ) : null}
    </section>
  );
}

/* --------------------------------------------------------- manipulate */

export function ManipulatePanel({
  selection, space, snap, snapStep, onSpace, onSnap, onSnapStep, onTransform, onClose, workspace,
}: {
  selection: NodeViewSelection | null;
  space: "world" | "local";
  snap: boolean;
  snapStep: number;
  onSpace: (space: "world" | "local") => void;
  onSnap: (enabled: boolean) => void;
  onSnapStep: (step: number) => void;
  onTransform: (patch: TransformPatch) => void;
  onClose: () => void;
  workspace: "3d" | "2d";
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className="studio-panel manipulate">
      <header className="studio-panel__header">
        <h2>Manipulação {workspace === "2d" ? "2D" : "3D"}</h2>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Manipulação"><IconClose size={15} /></button>
      </header>
      <div className="manipulate__options">
        <div className="manipulate__row">
          <span>Espaço:</span>
          <SelectBox className="manipulate__select" value={space} onChange={(next) => onSpace(next as "world" | "local")} options={[{ value: "world", label: "Global" }, { value: "local", label: "Local" }]} />
        </div>
        <div className="manipulate__row">
          <span>Snap:</span>
          <label className="mini-check"><input type="checkbox" checked={snap} onChange={() => onSnap(!snap)} /><span /></label>
          <SelectBox className="manipulate__select" value={String(snapStep)} onChange={(next) => onSnapStep(Number(next))} disabled={!snap} options={[0.1, 0.25, 0.5, 1].map((step) => ({ value: String(step), label: String(step) }))} />
        </div>
      </div>
      <button type="button" className="section-toggle" onClick={() => setOpen((value) => !value)}>
        <IconChevronDown size={14} className={open ? "" : "is-collapsed"} /> Transformação
      </button>
      {open ? selection ? <TransformFields selection={selection} onChange={onTransform} /> : <p className="panel-empty">Selecione um objeto na cena.</p> : null}
    </section>
  );
}

/* ---------------------------------------------------------- inspector */

function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="inspector-section">
      <button type="button" className="section-toggle" onClick={() => setOpen((value) => !value)}>
        <IconChevronDown size={14} className={open ? "" : "is-collapsed"} /> {title}
      </button>
      {open ? <div className="inspector-section__body">{children}</div> : null}
    </div>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <div className="prop-row"><span>{label}</span><div className="color-field"><input type="color" value={value} onChange={(event) => onChange(event.target.value)} /><code>{value.toUpperCase()}</code></div></div>;
}

function NumberRow({ label, value, onChange, min, max, step = 0.1, slider }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; slider?: boolean }) {
  return (
    <div className="prop-row">
      <span>{label}</span>
      {slider && min !== undefined && max !== undefined ? (
        <div className="slider-field">
          <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
          <input type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
        </div>
      ) : <input type="number" className="plain-number" step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />}
    </div>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <div className="prop-row"><span>{label}</span><button type="button" role="switch" aria-checked={value} className={`toggle toggle--sm${value ? " is-on" : ""}`} onClick={() => onChange(!value)}><span className="toggle__thumb" /></button></div>;
}

interface SelectOption {
  value: string;
  label: string;
  color?: string;
  hint?: string;
}

function SelectRow({ label, value, options, onChange }: { label: string; value: string; options: SelectOption[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    const update = () => {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const width = Math.max(190, Math.min(320, rect.width));
      const spaceBelow = window.innerHeight - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(120, Math.min(340, openAbove ? spaceAbove : spaceBelow));
      const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
      setMenuStyle(openAbove
        ? { left, bottom: window.innerHeight - rect.top + gap, width, maxHeight }
        : { left, top: rect.bottom + gap, width, maxHeight });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="prop-row">
      <span>{label}</span>
      <button ref={buttonRef} type="button" className={`select-field${open ? " is-open" : ""}`} onClick={() => setOpen((current) => !current)} aria-haspopup="listbox" aria-expanded={open}>
        {selected?.color ? <i className="select-field__swatch" style={{ background: selected.color }} /> : null}
        <span className="select-field__label">{selected?.label ?? "—"}</span>
        <IconChevronDown size={13} className="select-field__chevron" />
      </button>
      {open && menuStyle ? createPortal(
        <div ref={menuRef} className="select-popover" role="listbox" style={{ position: "fixed", left: menuStyle.left, top: menuStyle.top, bottom: menuStyle.bottom, width: menuStyle.width, maxHeight: menuStyle.maxHeight }}>
          {options.map((option) => (
            <button key={option.value} type="button" role="option" aria-selected={option.value === value} className={`select-popover__option${option.value === value ? " is-selected" : ""}`} onClick={() => { onChange(option.value); setOpen(false); }}>
              {option.color ? <i className="select-popover__swatch" style={{ background: option.color }} /> : <span className="select-popover__swatch select-popover__swatch--empty" />}
              <span className="select-popover__copy">
                <span>{option.label}</span>
                {option.hint ? <small>{option.hint}</small> : null}
              </span>
              {option.value === value ? <IconCheck size={14} className="select-popover__check" /> : null}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

function TextArea({ label, value, onChange, rows = 8 }: { label: string; value: string; onChange: (value: string) => void; rows?: number }) {
  return <div className="prop-column"><span>{label}</span><textarea className="prop-textarea" rows={rows} value={value} onChange={(event) => onChange(event.target.value)} spellCheck={false} /></div>;
}

function Action({ children, onClick, danger }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return <button type="button" className={`inspector-action${danger ? " is-danger" : ""}`} onClick={onClick}>{children}</button>;
}

interface InspectorProps {
  selection: StudioSelection | null;
  engine: GameEngine | null;
  lastNodeId: string | null;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onTransform: (patch: TransformPatch) => void;
  onRefresh: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function InspectorPanel({ selection, engine, lastNodeId, canBack, canForward, onBack, onForward, onTransform, onRefresh, onClose, onOpenSettings }: InspectorProps) {
  const [filter, setFilter] = useState("");
  const [locked, setLocked] = useState(false);
  const term = filter.trim().toLowerCase();
  const show = (title: string) => !term || title.toLowerCase().includes(term);
  const asset = selection?.kind === "asset" ? engine?.getAsset<{ name?: string }>(selection.assetKind, selection.id) : null;
  const title = selection?.kind === "node" ? selection.name : asset?.name ?? "Nenhum objeto";
  const update = (fn: (engine: GameEngine, id: string) => void) => {
    if (!engine || selection?.kind !== "node") return;
    fn(engine, selection.id);
    onRefresh();
  };

  return (
    <section className="studio-panel inspector">
      <header className="studio-panel__header"><h2>Inspetor</h2><button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Inspetor"><IconClose size={15} /></button></header>
      <div className="inspector__object">
        <span className="inspector__object-icon">{selection?.kind === "node" ? (selection.type === "light" ? <IconSun size={16} /> : selection.type === "camera" ? <IconCamera size={16} /> : selection.type === "sprite" ? <IconImage size={16} /> : selection.type === "audio" ? <IconMusic size={16} /> : selection.type === "particles" ? <IconBolt size={16} /> : <IconCube size={16} />) : selection?.kind === "asset" ? <IconImage size={16} /> : null}</span>
        <strong>{title}</strong>
        <div className="inspector__nav">
          <button type="button" onClick={onBack} disabled={!canBack} aria-label="Seleção anterior"><IconChevronRight size={14} className="flip" /></button>
          <button type="button" onClick={onForward} disabled={!canForward} aria-label="Próxima seleção"><IconChevronRight size={14} /></button>
          <button type="button" className={locked ? "is-active" : ""} onClick={() => setLocked((value) => !value)} aria-label="Bloquear edição"><IconLock size={14} /></button>
        </div>
      </div>
      <div className="inspector__filter">
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={selection?.kind === "asset" ? "Filtrar propriedades do recurso..." : "Filtrar propriedades..."} aria-label="Filtrar propriedades" />
      </div>
      <div className="inspector__scroll">
        {!selection ? (
          <div className="inspector__empty">
            <IconCube size={46} />
            <strong>Nenhum objeto selecionado</strong>
            <p>Selecione um item na Hierarquia ou clique na Viewport.</p>
          </div>
        )
          : selection.kind === "node" ? (
            <NodeInspector selection={selection} engine={engine} locked={locked} show={show} update={update} onTransform={onTransform} onOpenSettings={onOpenSettings} />
          ) : (
            <AssetInspector selection={selection} engine={engine} locked={locked} lastNodeId={lastNodeId} onRefresh={onRefresh} />
          )}
      </div>
    </section>
  );
}

function NodeInspector({
  selection, engine, locked, show, update, onTransform, onOpenSettings,
}: {
  selection: NodeViewSelection;
  engine: GameEngine | null;
  locked: boolean;
  show: (title: string) => boolean;
  update: (fn: (engine: GameEngine, id: string) => void) => void;
  onTransform: (patch: TransformPatch) => void;
  onOpenSettings: () => void;
}) {
  const node = selection.node;
  const assets = engine?.getAssets();
  if (node.type === "root") {
    return (
      <>
        <Section title="Cena">
          <div className="prop-row"><span>Nome</span><code className="prop-code">{node.name}</code></div>
          <div className="prop-row"><span>Escala do grid</span><code className="prop-code">{engine?.getSceneSettings().gridSize ?? 0}</code></div>
          <Action onClick={onOpenSettings}>Configurações da cena e renderização</Action>
        </Section>
        <Section title="Avançado" defaultOpen={false}>
          <div className="prop-row"><span>ID</span><code className="prop-code">{node.id}</code></div>
          <div className="prop-row"><span>Tipo</span><code className="prop-code">{node.type}</code></div>
        </Section>
      </>
    );
  }
  const { mesh, sprite, light, camera, particles, audio, ui } = node;
  const body = node.body ?? DEFAULT_BODY;
  const player = node.player ?? DEFAULT_PLAYER;
  const materials = assets?.materials ?? [];
  const scripts = assets?.scripts ?? [];
  const audioAssets = assets?.audio ?? [];
  const attached = new Set(node.scripts.map((ref) => ref.assetId));
  const available = scripts.filter((script) => !attached.has(script.id));

  return (
    <>
      {show("Transformação") ? <Section title="Transformação"><TransformFields selection={selection} disabled={locked} onChange={onTransform} /></Section> : null}
      {show("Jogador") && (node.player || node.type === "group" || node.type === "mesh") ? (
        <Section title="Jogador" defaultOpen={Boolean(node.player)}>
          <ToggleRow label="Controlar no play" value={Boolean(node.player?.enabled)} onChange={(value) => update((current, id) => current.updatePlayer(id, { enabled: value }))} />
          {node.player ? <>
            <SelectRow label="Câmera" value={player.cameraMode} options={[{ value: "third", label: "3ª pessoa" }, { value: "first", label: "1ª pessoa" }]} onChange={(value) => update((current, id) => current.updatePlayer(id, { cameraMode: value as typeof player.cameraMode }))} />
            <NumberRow label="Velocidade" value={player.speed} min={0.5} max={30} step={0.1} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { speed: value }))} />
            <NumberRow label="Multiplicador de corrida" value={player.sprintMultiplier} min={1} max={4} step={0.05} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { sprintMultiplier: value }))} />
            <NumberRow label="Impulso do pulo" value={player.jumpVelocity} min={0} max={30} step={0.1} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { jumpVelocity: value }))} />
            <NumberRow label="Gravidade" value={player.gravity} min={0} max={80} step={0.5} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { gravity: value }))} />
            {player.cameraMode === "first" ? (
              <NumberRow label="Altura dos olhos" value={player.eyeHeight} min={0.2} max={5} step={0.05} onChange={(value) => update((current, id) => current.updatePlayer(id, { eyeHeight: value }))} />
            ) : <>
              <NumberRow label="Distância da câmera" value={player.cameraDistance} min={1} max={30} step={0.1} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { cameraDistance: value }))} />
              <NumberRow label="Altura da câmera" value={player.cameraHeight} min={0.2} max={8} step={0.05} onChange={(value) => update((current, id) => current.updatePlayer(id, { cameraHeight: value }))} />
            </>}
            <NumberRow label="Campo de visão" value={player.cameraFov} min={30} max={110} step={1} slider onChange={(value) => update((current, id) => current.updatePlayer(id, { cameraFov: value }))} />
            <NumberRow label="Sensibilidade do mouse" value={player.lookSensitivity} min={0.0005} max={0.01} step={0.0005} onChange={(value) => update((current, id) => current.updatePlayer(id, { lookSensitivity: value }))} />
            <ToggleRow label="Girar para a direção do movimento" value={player.rotateToMove} onChange={(value) => update((current, id) => current.updatePlayer(id, { rotateToMove: value }))} />
            <Action onClick={() => update((current, id) => current.updatePlayer(id, { ...DEFAULT_PLAYER }))}>Restaurar jogador padrão</Action>
          </> : (
            <Action onClick={() => update((current, id) => current.updatePlayer(id, { enabled: true }))}>Tornar este nó jogável</Action>
          )}
        </Section>
      ) : null}
      {ui && show("UI 2D") ? (
        <Section title={`UI 2D · ${ui.kind}`}>
          <NumberRow label="Largura (px)" value={ui.width} min={1} max={1920} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { width: Math.max(1, value) }))} />
          <NumberRow label="Altura (px)" value={ui.height} min={1} max={1080} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { height: Math.max(1, value) }))} />
          {(["text", "button", "textfield", "checkbox"] as string[]).includes(ui.kind) ? (
            <div className="prop-row"><span>Texto</span><input className="prop-text" value={ui.text} onChange={(event) => update((current, id) => current.updateUI(id, { text: event.target.value }))} /></div>
          ) : null}
          {ui.kind === "radio" ? (
            <div className="prop-row"><span>Opções</span><textarea className="prop-textarea" rows={3} value={ui.options.join("\n")} onChange={(event) => update((current, id) => current.updateUI(id, { options: event.target.value.split("\n").map((line) => line.trim()).filter(Boolean) }))} /></div>
          ) : null}
          {(["image", "sprite", "animation2d"] as string[]).includes(ui.kind) ? (
            <SelectRow label="Textura" value={ui.textureId ?? ""} options={[{ value: "", label: "Nenhuma" }, ...(assets?.textures ?? []).map((texture) => ({ value: texture.id, label: texture.name }))]} onChange={(value) => update((current, id) => current.updateUI(id, { textureId: value || null }))} />
          ) : null}
          <ColorRow label="Cor" value={ui.color} onChange={(value) => update((current, id) => current.updateUI(id, { color: value }))} />
          <div className="prop-row"><span>Fundo</span><div className="color-field"><input type="color" value={ui.background === "transparent" ? "#000000" : ui.background} onChange={(event) => update((current, id) => current.updateUI(id, { background: event.target.value }))} /><code>{ui.background}</code></div></div>
          <ColorRow label="Borda" value={ui.borderColor} onChange={(value) => update((current, id) => current.updateUI(id, { borderColor: value }))} />
          <NumberRow label="Espessura da borda" value={ui.borderWidth} min={0} max={20} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { borderWidth: value }))} />
          <NumberRow label="Raio" value={ui.radius} min={0} max={400} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { radius: value }))} />
          <NumberRow label="Tamanho da fonte" value={ui.fontSize} min={6} max={200} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { fontSize: value }))} />
          <NumberRow label="Peso da fonte" value={ui.fontWeight} min={100} max={900} step={100} onChange={(value) => update((current, id) => current.updateUI(id, { fontWeight: value }))} />
          <SelectRow label="Alinhamento" value={ui.align} options={[{ value: "left", label: "Esquerda" }, { value: "center", label: "Centro" }, { value: "right", label: "Direita" }]} onChange={(value) => update((current, id) => current.updateUI(id, { align: value as "left" | "center" | "right" }))} />
          {ui.kind === "progress" || ui.kind === "slider" ? <>
            <NumberRow label="Valor" value={ui.value} min={ui.min} max={ui.max} step={ui.step} slider onChange={(value) => update((current, id) => current.updateUI(id, { value }))} />
            <NumberRow label="Mínimo" value={ui.min} step={ui.step} onChange={(value) => update((current, id) => current.updateUI(id, { min: value }))} />
            <NumberRow label="Máximo" value={ui.max} step={ui.step} onChange={(value) => update((current, id) => current.updateUI(id, { max: value }))} />
            <NumberRow label="Passo" value={ui.step} min={0.001} step={0.1} onChange={(value) => update((current, id) => current.updateUI(id, { step: Math.max(0.001, value) }))} />
          </> : null}
          {ui.kind === "checkbox" ? <ToggleRow label="Marcado" value={ui.checked} onChange={(value) => update((current, id) => current.updateUI(id, { checked: value }))} /> : null}
          {ui.kind === "radio" ? <NumberRow label="Selecionado" value={ui.selected} min={0} max={Math.max(0, ui.options.length - 1)} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { selected: Math.round(value) }))} /> : null}
          {ui.kind === "scrollbar" ? <>
            <SelectRow label="Direção" value={ui.direction} options={[{ value: "horizontal", label: "Horizontal" }, { value: "vertical", label: "Vertical" }]} onChange={(value) => update((current, id) => current.updateUI(id, { direction: value as "horizontal" | "vertical", width: value === "vertical" ? 18 : 240, height: value === "vertical" ? 240 : 18 }))} />
            <NumberRow label="Rolagem" value={ui.scrollValue} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateUI(id, { scrollValue: value }))} />
          </> : null}
          {ui.kind === "tilemap" ? <>
            <NumberRow label="Colunas" value={ui.tileColumns} min={1} max={64} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { tileColumns: Math.round(value) }))} />
            <NumberRow label="Linhas" value={ui.tileRows} min={1} max={64} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { tileRows: Math.round(value) }))} />
            <NumberRow label="Tamanho do tile" value={ui.tileSize} min={4} max={256} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { tileSize: Math.round(value) }))} />
            <div className="prop-row"><span>Padrão</span><input className="prop-text" value={ui.tiles.join(",")} onChange={(event) => update((current, id) => current.updateUI(id, { tiles: event.target.value.split(",").map((value) => Number(value.trim()) || 0) }))} /></div>
            <Action onClick={() => update((current, id) => current.updateUI(id, { tiles: Array.from({ length: ui.tileColumns * ui.tileRows }, (_, index) => (index % 7 === 0 || index % 11 === 0 ? 1 : 0)) }))}>Gerar padrão de tiles</Action>
          </> : null}
          {ui.kind === "animation2d" ? <>
            <NumberRow label="Quadros por segundo" value={ui.frameRate} min={1} max={60} step={1} onChange={(value) => update((current, id) => current.updateUI(id, { frameRate: Math.max(1, value) }))} />
            <div className="prop-row"><span>Adicionar quadro</span><SelectBox className="prop-select" value="" placeholder="Selecionar textura..." onChange={(next) => { if (next) update((current, id) => current.updateUI(id, { frames: [...ui.frames, next] })); }} options={[{ value: "", label: "Selecionar textura..." }, ...(assets?.textures ?? []).map((texture) => ({ value: texture.id, label: texture.name }))]} /></div>
            <div className="prop-row"><span>Quadros ({ui.frames.length})</span><div className="inline-actions"><button type="button" className="ghost-btn" onClick={() => update((current, id) => current.updateUI(id, { frames: ui.frames.slice(0, -1) }))} disabled={ui.frames.length === 0}>Remover último</button></div></div>
          </> : null}
          {ui.kind === "shape" ? <SelectRow label="Forma" value={ui.shape} options={[{ value: "rect", label: "Retângulo" }, { value: "ellipse", label: "Elipse" }]} onChange={(value) => update((current, id) => current.updateUI(id, { shape: value as "rect" | "ellipse" }))} /> : null}
          <NumberRow label="Opacidade" value={ui.opacity} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateUI(id, { opacity: value }))} />
        </Section>
      ) : null}
      {mesh && show("Malha") ? (
        <Section title="Malha">
          <SelectRow label="Forma" value={mesh.primitive} options={[
            { value: "box", label: "Cubo" }, { value: "sphere", label: "Esfera" }, { value: "plane", label: "Plano" },
            { value: "cylinder", label: "Cilindro" }, { value: "cone", label: "Cone" }, { value: "torus", label: "Toro" },
            { value: "capsule", label: "Cápsula" }, { value: "octahedron", label: "Octaedro" }, { value: "terrain", label: "Terreno" }, { value: "model", label: "Modelo importado" },
          ]} onChange={(value) => update((current, id) => current.updateMesh(id, { primitive: value as typeof mesh.primitive, modelAssetId: value === "model" ? mesh.modelAssetId : null }))} />
          {mesh.primitive === "model" ? <>
            <SelectRow label="Modelo" value={mesh.modelAssetId ?? ""} options={[{ value: "", label: "Nenhum" }, ...(assets?.models ?? []).map((model) => ({ value: model.id, label: model.name }))]} onChange={(value) => update((current, id) => current.updateMesh(id, { modelAssetId: value || null }))} />
            {(() => {
              const model = assets?.models.find((item) => item.id === mesh.modelAssetId);
              if (!model?.animations?.length) return null;
              return <SelectRow label="Animação" value={mesh.modelClip ?? ""} options={[{ value: "", label: "Nenhuma" }, ...model.animations.map((name) => ({ value: name, label: name }))]} onChange={(value) => update((current, id) => current.setModelClip(id, value || null))} />;
            })()}
            {(() => {
              const model = assets?.models.find((item) => item.id === mesh.modelAssetId);
              if (!model?.dimensions) return null;
              return <><div className="prop-row"><span>Dimensões</span><code className="prop-code">{model.dimensions.map((value) => value.toFixed(2)).join(" × ")} m</code></div>{model.unitLabel ? <div className="prop-row"><span>Unidade</span><code className="prop-code">{model.unitLabel}</code></div> : null}</>;
            })()}
          </> : null}
          <SelectRow label="Material" value={mesh.materialId ?? ""} options={[{ value: "", label: "Padrão" }, ...materials.map((material) => ({ value: material.id, label: material.name, color: material.color, hint: material.kind.toUpperCase() }))]} onChange={(value) => update((current, id) => current.setNodeMaterial(id, value || null))} />
          <ToggleRow label="Projeta sombra" value={mesh.castShadow} onChange={(value) => update((current, id) => current.updateMesh(id, { castShadow: value }))} />
          <ToggleRow label="Recebe sombra" value={mesh.receiveShadow} onChange={(value) => update((current, id) => current.updateMesh(id, { receiveShadow: value }))} />
          <Action onClick={() => update((current, id) => current.updateBody(id, { enabled: true, type: node.body?.type ?? "static", shape: "box" }))}>{node.body?.enabled ? "Recalcular colisor da malha" : "Adicionar colisão à malha"}</Action>
        </Section>
      ) : null}
      {node.terrain && show("Terreno") ? (
        <Section title="Terreno" defaultOpen>
          <NumberRow label="Tamanho" value={node.terrain.size} min={2} max={5000} step={1} onChange={(value) => update((current, id) => current.updateTerrain(id, { size: value }))} />
          <NumberRow label="Divisões" value={node.terrain.segments} min={4} max={256} step={1} onChange={(value) => update((current, id) => current.updateTerrain(id, { segments: value }))} />
          <NumberRow label="Altura" value={node.terrain.height} min={0} max={500} step={0.5} slider onChange={(value) => update((current, id) => current.updateTerrain(id, { height: value }))} />
          <NumberRow label="Rugosidade" value={node.terrain.roughness} min={0.05} max={1} step={0.05} slider onChange={(value) => update((current, id) => current.updateTerrain(id, { roughness: value }))} />
          <NumberRow label="Semente" value={node.terrain.seed} min={1} max={9999} step={1} onChange={(value) => update((current, id) => current.updateTerrain(id, { seed: value }))} />
          <Action onClick={() => update((current, id) => current.updateTerrain(id, { seed: Math.floor(Math.random() * 9999) + 1 }))}>Gerar novo relevo</Action>
          <Action onClick={() => update((current, id) => current.updateTerrain(id, { ...DEFAULT_TERRAIN }))}>Restaurar terreno padrão</Action>
        </Section>
      ) : null}
      {sprite && show("Sprite") ? (
        <Section title="Sprite">
          <SelectRow label="Material" value={sprite.materialId ?? ""} options={[{ value: "", label: "Padrão" }, ...materials.map((material) => ({ value: material.id, label: material.name, color: material.color, hint: material.kind.toUpperCase() }))]} onChange={(value) => update((current, id) => current.setNodeMaterial(id, value || null))} />
          <NumberRow label="Largura" value={sprite.width} step={0.1} onChange={(value) => update((current, id) => current.updateSprite(id, { width: Math.max(0.01, value) }))} />
          <NumberRow label="Altura" value={sprite.height} step={0.1} onChange={(value) => update((current, id) => current.updateSprite(id, { height: Math.max(0.01, value) }))} />
          <ToggleRow label="Inverter X" value={sprite.flipX} onChange={(value) => update((current, id) => current.updateSprite(id, { flipX: value }))} />
          <ToggleRow label="Inverter Y" value={sprite.flipY} onChange={(value) => update((current, id) => current.updateSprite(id, { flipY: value }))} />
          <ToggleRow label="Projeta sombra" value={sprite.castShadow} onChange={(value) => update((current, id) => current.updateSprite(id, { castShadow: value }))} />
          <ToggleRow label="Recebe sombra" value={sprite.receiveShadow} onChange={(value) => update((current, id) => current.updateSprite(id, { receiveShadow: value }))} />
        </Section>
      ) : null}
      {light && show("Luz") ? (
        <Section title="Luz">
          <SelectRow label="Tipo" value={light.kind} options={[{ value: "directional", label: "Direcional" }, { value: "point", label: "Pontual" }, { value: "spot", label: "Holofote" }]} onChange={(value) => update((current, id) => current.updateLight(id, { kind: value as typeof light.kind }))} />
          <ColorRow label="Cor" value={light.color} onChange={(value) => update((current, id) => current.updateLight(id, { color: value }))} />
          <NumberRow label="Intensidade" value={light.intensity} min={0} max={10} step={0.1} slider onChange={(value) => update((current, id) => current.updateLight(id, { intensity: value }))} />
          {light.kind !== "directional" ? <NumberRow label="Alcance" value={light.range} min={0} max={100} step={0.5} slider onChange={(value) => update((current, id) => current.updateLight(id, { range: value }))} /> : null}
          {light.kind === "spot" ? <>
            <NumberRow label="Ângulo" value={light.angle} min={0.05} max={1.5} step={0.01} slider onChange={(value) => update((current, id) => current.updateLight(id, { angle: value }))} />
            <NumberRow label="Penumbra" value={light.penumbra} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateLight(id, { penumbra: value }))} />
          </> : null}
          <ToggleRow label="Sombras" value={light.castShadow} onChange={(value) => update((current, id) => current.updateLight(id, { castShadow: value }))} />
          <SelectRow label="Mapa de sombra" value={String(light.shadowMapSize)} options={[512, 1024, 2048, 4096].map((size) => ({ value: String(size), label: String(size) }))} onChange={(value) => update((current, id) => current.updateLight(id, { shadowMapSize: Number(value) }))} />
          <NumberRow label="Bias" value={light.shadowBias} step={0.0001} onChange={(value) => update((current, id) => current.updateLight(id, { shadowBias: value }))} />
          <NumberRow label="Normal bias" value={light.shadowNormalBias} step={0.005} onChange={(value) => update((current, id) => current.updateLight(id, { shadowNormalBias: value }))} />
          <NumberRow label="Raio" value={light.shadowRadius} step={0.1} onChange={(value) => update((current, id) => current.updateLight(id, { shadowRadius: value }))} />
        </Section>
      ) : null}
      {camera && show("Câmera") ? (
        <Section title="Câmera">
          <SelectRow label="Projeção" value={camera.projection} options={[{ value: "perspective", label: "Perspectiva" }, { value: "orthographic", label: "Ortográfica" }]} onChange={(value) => update((current, id) => current.updateCamera(id, { projection: value as typeof camera.projection }))} />
          {camera.projection === "perspective" ? <NumberRow label="FOV" value={camera.fov} min={5} max={150} step={1} slider onChange={(value) => update((current, id) => current.updateCamera(id, { fov: value }))} /> : <NumberRow label="Altura ortográfica" value={camera.orthoSize} min={1} max={60} step={0.5} slider onChange={(value) => update((current, id) => current.updateCamera(id, { orthoSize: value }))} />}
          <NumberRow label="Near" value={camera.near} step={0.01} onChange={(value) => update((current, id) => current.updateCamera(id, { near: Math.max(0.01, value) }))} />
          <NumberRow label="Far" value={camera.far} step={1} onChange={(value) => update((current, id) => current.updateCamera(id, { far: Math.max(1, value) }))} />
          <ToggleRow label="Câmera ativa" value={camera.active} onChange={(value) => update((current, id) => current.updateCamera(id, { active: value }))} />
          <Action onClick={() => update((current, id) => current.setActiveCamera(id))}>Usar esta câmera no jogo</Action>
        </Section>
      ) : null}
      {show("Física") ? (
        <Section title="Física" defaultOpen={Boolean(node.body)}>
          <ToggleRow label="Corpo rígido" value={Boolean(node.body?.enabled)} onChange={(value) => update((current, id) => current.updateBody(id, { enabled: value }))} />
          {node.body?.enabled ? <>
            <SelectRow label="Tipo" value={body.type} options={[{ value: "dynamic", label: "Dinâmico" }, { value: "static", label: "Estático" }, { value: "kinematic", label: "Cinematic" }]} onChange={(value) => update((current, id) => current.updateBody(id, { type: value as typeof body.type }))} />
            <SelectRow label="Forma" value={body.shape} options={[{ value: "box", label: "Caixa" }, { value: "sphere", label: "Esfera" }, { value: "circle", label: "Círculo" }, { value: "plane", label: "Plano" }]} onChange={(value) => update((current, id) => current.updateBody(id, { shape: value as typeof body.shape }))} />
            <NumberRow label="Massa" value={body.mass} min={0} max={100} step={0.1} slider onChange={(value) => update((current, id) => current.updateBody(id, { mass: value }))} />
            <NumberRow label="Atrito" value={body.friction} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateBody(id, { friction: value }))} />
            <NumberRow label="Restituição" value={body.restitution} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateBody(id, { restitution: value }))} />
            <NumberRow label="Escala de gravidade" value={body.gravityScale} min={-2} max={3} step={0.05} slider onChange={(value) => update((current, id) => current.updateBody(id, { gravityScale: value }))} />
            <NumberRow label="Amortecimento linear" value={body.linearDamping} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateBody(id, { linearDamping: value }))} />
            <NumberRow label="Amortecimento angular" value={body.angularDamping} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateBody(id, { angularDamping: value }))} />
            <NumberRow label="Deslocamento Y" value={body.offsetY} step={0.05} onChange={(value) => update((current, id) => current.updateBody(id, { offsetY: value }))} />
            <ToggleRow label="Mostrar colisor" value={body.debug} onChange={(value) => update((current, id) => current.updateBody(id, { debug: value }))} />
          </> : null}
        </Section>
      ) : null}
      {particles && show("Partículas") ? (
        <Section title="Partículas">
          <NumberRow label="Quantidade" value={particles.count} step={1} onChange={(value) => update((current, id) => current.updateParticleComponent(id, { count: Math.max(1, Math.round(value)) }))} />
          <ColorRow label="Cor" value={particles.color} onChange={(value) => update((current, id) => current.updateParticleComponent(id, { color: value }))} />
          <NumberRow label="Tamanho" value={particles.size} min={0.01} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateParticleComponent(id, { size: value }))} />
          <NumberRow label="Velocidade" value={particles.speed} min={0} max={10} step={0.1} slider onChange={(value) => update((current, id) => current.updateParticleComponent(id, { speed: value }))} />
          <NumberRow label="Dispersão" value={particles.spread} min={0.1} max={10} step={0.1} slider onChange={(value) => update((current, id) => current.updateParticleComponent(id, { spread: value }))} />
          <NumberRow label="Vida" value={particles.lifetime} min={0.2} max={20} step={0.1} slider onChange={(value) => update((current, id) => current.updateParticleComponent(id, { lifetime: value }))} />
          <NumberRow label="Gravidade" value={particles.gravity} min={-5} max={10} step={0.1} slider onChange={(value) => update((current, id) => current.updateParticleComponent(id, { gravity: value }))} />
        </Section>
      ) : null}
      {audio && show("Áudio") ? (
        <Section title="Áudio">
          <SelectRow label="Clipe" value={audio.assetId ?? ""} options={[{ value: "", label: "Nenhum" }, ...audioAssets.map((item) => ({ value: item.id, label: item.name }))]} onChange={(value) => update((current, id) => current.updateAudioComponent(id, { assetId: value || null }))} />
          <NumberRow label="Volume" value={audio.volume} min={0} max={1} step={0.01} slider onChange={(value) => update((current, id) => current.updateAudioComponent(id, { volume: value }))} />
          <ToggleRow label="Repetir" value={audio.loop} onChange={(value) => update((current, id) => current.updateAudioComponent(id, { loop: value }))} />
          <ToggleRow label="Tocar ao executar" value={audio.autoplay} onChange={(value) => update((current, id) => current.updateAudioComponent(id, { autoplay: value }))} />
        </Section>
      ) : null}
      {show("Scripts") ? (
        <Section title="Scripts" defaultOpen={node.scripts.length > 0}>
          {node.scripts.length === 0 ? <p className="panel-empty">Nenhum script vinculado.</p> : null}
          {node.scripts.map((ref) => {
            const script = scripts.find((item) => item.id === ref.assetId);
            if (!script) return null;
            return (
              <div key={ref.assetId} className="prop-row">
                <span>{script.name}</span>
                <div className="inline-actions">
                  <button type="button" className={`mini-check${ref.enabled ? " is-on" : ""}`} onClick={() => update((current, id) => current.toggleNodeScript(id, ref.assetId, !ref.enabled))} aria-label="Ativar script"><span /></button>
                  <button type="button" className="panel-close" onClick={() => update((current, id) => current.removeScriptFromNode(id, ref.assetId))} aria-label="Remover script"><IconTrash size={13} /></button>
                </div>
              </div>
            );
          })}
          {available.length > 0 ? (
            <div className="prop-row">
              <span>Adicionar</span>
              <SelectBox className="prop-select" value="" placeholder="Selecionar script..." onChange={(next) => { if (next) update((current, id) => current.addScriptToNode(id, next)); }} options={[{ value: "", label: "Selecionar script..." }, ...available.map((script) => ({ value: script.id, label: script.name }))]} />
            </div>
          ) : null}
        </Section>
      ) : null}
      {show("Avançado") ? (
        <Section title="Avançado" defaultOpen={false}>
          <div className="prop-row"><span>ID</span><code className="prop-code">{node.id}</code></div>
          <div className="prop-row"><span>Tipo</span><code className="prop-code">{node.type}</code></div>
          <ToggleRow label="Visível" value={selection.visible} onChange={(value) => update((current, id) => current.setNodeVisible(id, value))} />
        </Section>
      ) : null}
    </>
  );
}

function AssetInspector({ selection, engine, locked, lastNodeId, onRefresh }: { selection: Extract<StudioSelection, { kind: "asset" }>; engine: GameEngine | null; locked: boolean; lastNodeId: string | null; onRefresh: () => void }) {
  if (!engine) return null;
  const asset = engine.getAsset<Record<string, unknown>>(selection.assetKind, selection.id);
  if (!asset) return <p className="panel-empty">Recurso não encontrado.</p>;
  const assets = engine.getAssets();
  const name = String(asset.name ?? selection.id);
  const apply = (fn: () => void) => { if (!locked) { fn(); onRefresh(); } };

  if (selection.assetKind === "textures") {
    const texture = asset as unknown as TextureAsset;
    return (
      <>
        <Section title="Textura">
          <div className="texture-preview"><img src={texture.dataUrl} alt={texture.name} /></div>
          <div className="prop-row"><span>Dimensões</span><code className="prop-code">{texture.width} × {texture.height}</code></div>
          <SelectRow label="Wrap" value={texture.wrap} options={[{ value: "repeat", label: "Repetir" }, { value: "clamp", label: "Fixar" }, { value: "mirror", label: "Espelhar" }]} onChange={(value) => apply(() => engine.updateTextureAsset(texture.id, { wrap: value as TextureAsset["wrap"] }))} />
          <SelectRow label="Filtro" value={texture.filter} options={[{ value: "linear", label: "Linear" }, { value: "nearest", label: "Nearest" }]} onChange={(value) => apply(() => engine.updateTextureAsset(texture.id, { filter: value as TextureAsset["filter"] }))} />
          <NumberRow label="Repetir X" value={texture.repeatX} step={0.1} onChange={(value) => apply(() => engine.updateTextureAsset(texture.id, { repeatX: value }))} />
          <NumberRow label="Repetir Y" value={texture.repeatY} step={0.1} onChange={(value) => apply(() => engine.updateTextureAsset(texture.id, { repeatY: value }))} />
          <Action onClick={() => apply(() => { const id = engine.createMaterial(`Material ${texture.name}`); engine.updateMaterialAsset(id, { textureId: texture.id }); })}>Criar material com esta textura</Action>
        </Section>
        <Section title="Origem" defaultOpen={false}>
          <div className="prop-row"><span>Gerada</span><code className="prop-code">{texture.generator ? texture.generator.kind : "arquivo"}</code></div>
          <Action danger onClick={() => apply(() => engine.deleteTexture(texture.id))}>Excluir textura</Action>
        </Section>
      </>
    );
  }

  if (selection.assetKind === "materials") {
    const material = asset as unknown as MaterialAsset;
    const set = (patch: Partial<MaterialAsset>) => apply(() => engine.updateMaterialAsset(material.id, patch));
    const textureOptions = [{ value: "", label: "Nenhuma" }, ...assets.textures.map((texture) => ({ value: texture.id, label: texture.name }))];
    const textureRow = (label: string, key: keyof MaterialAsset) => (
      <SelectRow label={label} value={String(material[key] ?? "")} options={textureOptions} onChange={(value) => set({ [key]: value || null } as Partial<MaterialAsset>)} />
    );
    return (
      <>
        <Section title="Material">
          <SelectRow label="Modelo" value={material.kind} options={[{ value: "pbr", label: "PBR (Físico)" }, { value: "toon", label: "Toon / Anime" }, { value: "unlit", label: "Sem iluminação" }, { value: "shader", label: "Shader" }]} onChange={(value) => set({ kind: value as MaterialAsset["kind"] })} />
          {lastNodeId ? <Action onClick={() => apply(() => engine.setNodeMaterial(lastNodeId, material.id))}>Aplicar ao nó selecionado anteriormente</Action> : null}
          <ColorRow label="Cor base" value={material.color} onChange={(value) => set({ color: value })} />
          <NumberRow label="Metalicidade" value={material.metalness} min={0} max={1} step={0.01} slider onChange={(value) => set({ metalness: value })} />
          <NumberRow label="Rugosidade" value={material.roughness} min={0} max={1} step={0.01} slider onChange={(value) => set({ roughness: value })} />
          <ColorRow label="Emissivo" value={material.emissive} onChange={(value) => set({ emissive: value })} />
          <NumberRow label="Intensidade emissiva" value={material.emissiveIntensity} min={0} max={10} step={0.05} slider onChange={(value) => set({ emissiveIntensity: value })} />
          <NumberRow label="Opacidade" value={material.opacity} min={0} max={1} step={0.01} slider onChange={(value) => set({ opacity: value, transparent: value < 1 })} />
          <ToggleRow label="Transparente" value={material.transparent} onChange={(value) => set({ transparent: value })} />
          <NumberRow label="Teste alfa" value={material.alphaTest ?? 0} min={0} max={1} step={0.01} slider onChange={(value) => set({ alphaTest: value })} />
          <ToggleRow label="Escrita de profundidade" value={material.depthWrite ?? true} onChange={(value) => set({ depthWrite: value })} />
          <ToggleRow label="Aramado" value={material.wireframe} onChange={(value) => set({ wireframe: value })} />
          <SelectRow label="Lado" value={material.side} options={[{ value: "front", label: "Frente" }, { value: "back", label: "Trás" }, { value: "double", label: "Duplo" }]} onChange={(value) => set({ side: value as MaterialAsset["side"] })} />
          <ToggleRow label="Sombreamento plano" value={material.flatShading} onChange={(value) => set({ flatShading: value })} />
          {material.kind === "shader" ? <SelectRow label="Shader" value={material.shaderId ?? ""} options={[{ value: "", label: "Nenhum" }, ...assets.shaders.map((shader) => ({ value: shader.id, label: shader.name }))]} onChange={(value) => set({ shaderId: value || null })} /> : null}
        </Section>

        {material.kind === "pbr" ? (
          <Section title="PBR / Superfície" defaultOpen>
            <NumberRow label="Verniz" value={material.clearcoat ?? 0} min={0} max={1} step={0.01} slider onChange={(value) => set({ clearcoat: value })} />
            <NumberRow label="Rugosidade do verniz" value={material.clearcoatRoughness ?? 0.2} min={0} max={1} step={0.01} slider onChange={(value) => set({ clearcoatRoughness: value })} />
            <NumberRow label="Brilho lateral" value={material.sheen ?? 0} min={0} max={1} step={0.01} slider onChange={(value) => set({ sheen: value })} />
            <ColorRow label="Cor do brilho lateral" value={material.sheenColor ?? "#ffffff"} onChange={(value) => set({ sheenColor: value })} />
            <NumberRow label="Rugosidade do brilho lateral" value={material.sheenRoughness ?? 0.5} min={0} max={1} step={0.01} slider onChange={(value) => set({ sheenRoughness: value })} />
            <NumberRow label="Transmissão" value={material.transmission ?? 0} min={0} max={1} step={0.01} slider onChange={(value) => set({ transmission: value })} />
            <NumberRow label="Espessura" value={material.thickness ?? 0.5} min={0} max={10} step={0.05} slider onChange={(value) => set({ thickness: value })} />
            <NumberRow label="Índice de refração" value={material.ior ?? 1.5} min={1} max={2.5} step={0.01} slider onChange={(value) => set({ ior: value })} />
            <ColorRow label="Atenuação" value={material.attenuationColor ?? "#ffffff"} onChange={(value) => set({ attenuationColor: value })} />
            <NumberRow label="Distância de atenuação" value={material.attenuationDistance ?? 10} min={0.1} max={100} step={0.1} slider onChange={(value) => set({ attenuationDistance: value })} />
            <NumberRow label="Intensidade especular" value={material.specularIntensity ?? 1} min={0} max={2} step={0.01} slider onChange={(value) => set({ specularIntensity: value })} />
            <ColorRow label="Cor especular" value={material.specularColor ?? "#ffffff"} onChange={(value) => set({ specularColor: value })} />
            <NumberRow label="Intensidade do ambiente" value={material.envMapIntensity ?? 1} min={0} max={3} step={0.05} slider onChange={(value) => set({ envMapIntensity: value })} />
          </Section>
        ) : null}

        {material.kind === "toon" ? (
          <Section title="Toon / Anime" defaultOpen>
            <NumberRow label="Degraus de sombreamento" value={material.toonSteps ?? 4} min={2} max={8} step={1} slider onChange={(value) => set({ toonSteps: Math.round(value) })} />
            <ColorRow label="Luz de contorno" value={material.toonRimColor ?? "#ffffff"} onChange={(value) => set({ toonRimColor: value })} />
            <NumberRow label="Força da luz de contorno" value={material.toonRimStrength ?? 0.18} min={0} max={1} step={0.01} slider onChange={(value) => set({ toonRimStrength: value })} />
            <NumberRow label="Força do especular" value={material.toonSpecularStrength ?? 0.12} min={0} max={1} step={0.01} slider onChange={(value) => set({ toonSpecularStrength: value })} />
            <ColorRow label="Cor do contorno" value={material.outlineColor ?? "#090b10"} onChange={(value) => set({ outlineColor: value })} />
            <NumberRow label="Espessura do contorno" value={material.outlineWidth ?? 0.035} min={0} max={0.2} step={0.005} slider onChange={(value) => set({ outlineWidth: value })} />
            <NumberRow label="Opacidade do contorno" value={material.outlineOpacity ?? 0.9} min={0} max={1} step={0.01} slider onChange={(value) => set({ outlineOpacity: value })} />
          </Section>
        ) : null}

        <Section title="Texturas" defaultOpen>
          {textureRow("Cor base", "textureId")}
          {material.kind !== "unlit" ? textureRow("Normal", "normalTextureId") : null}
          {material.kind === "pbr" ? textureRow("Rugosidade", "roughnessTextureId") : null}
          {material.kind === "pbr" ? textureRow("Metalicidade", "metalnessTextureId") : null}
          {material.kind !== "unlit" ? textureRow("Oclusão (AO)", "aoTextureId") : null}
          {material.kind !== "unlit" ? textureRow("Emissivo", "emissiveTextureId") : null}
          {textureRow("Opacidade", "opacityTextureId")}
          <NumberRow label="Escala U" value={material.textureScaleX ?? 1} min={0.01} max={20} step={0.05} slider onChange={(value) => set({ textureScaleX: value })} />
          <NumberRow label="Escala V" value={material.textureScaleY ?? 1} min={0.01} max={20} step={0.05} slider onChange={(value) => set({ textureScaleY: value })} />
          <NumberRow label="Deslocamento U" value={material.textureOffsetX ?? 0} min={-10} max={10} step={0.01} slider onChange={(value) => set({ textureOffsetX: value })} />
          <NumberRow label="Deslocamento V" value={material.textureOffsetY ?? 0} min={-10} max={10} step={0.01} slider onChange={(value) => set({ textureOffsetY: value })} />
          {material.kind !== "unlit" ? <NumberRow label="Força da normal" value={material.normalScale ?? 1} min={0} max={4} step={0.05} slider onChange={(value) => set({ normalScale: value })} /> : null}
          {material.kind !== "unlit" ? <NumberRow label="Intensidade AO" value={material.aoIntensity ?? 1} min={0} max={3} step={0.05} slider onChange={(value) => set({ aoIntensity: value })} /> : null}
        </Section>

        <Section title="Contorno" defaultOpen={false}>
          <ColorRow label="Cor" value={material.outlineColor ?? "#090b10"} onChange={(value) => set({ outlineColor: value })} />
          <NumberRow label="Espessura" value={material.outlineWidth ?? 0.035} min={0} max={0.2} step={0.005} slider onChange={(value) => set({ outlineWidth: value })} />
          <NumberRow label="Opacidade" value={material.outlineOpacity ?? 0.9} min={0} max={1} step={0.01} slider onChange={(value) => set({ outlineOpacity: value })} />
        </Section>

        <Section title="Avançado" defaultOpen={false}>
          <div className="prop-row"><span>ID</span><code className="prop-code">{name}</code></div>
          <Action danger onClick={() => apply(() => engine.deleteMaterial(material.id))}>Excluir material</Action>
        </Section>
      </>
    );
  }

  if (selection.assetKind === "shaders") {
    const shader = asset as unknown as ShaderAsset;
    return (
      <>
        <Section title="Shader">
          <div className="prop-row"><span>Estado</span><code className={`prop-code${shader.compileError ? " is-error" : ""}`}>{shader.compileError ? "Erro" : "OK"}</code></div>
          <TextArea label="Vertex" value={shader.vertex} rows={7} onChange={(value) => apply(() => engine.updateShaderAsset(shader.id, { vertex: value }))} />
          <TextArea label="Fragment" value={shader.fragment} rows={10} onChange={(value) => apply(() => engine.updateShaderAsset(shader.id, { fragment: value }))} />
          {shader.uniforms.map((uniform, index) => (
            <div key={`${uniform.name}-${index}`} className="prop-row">
              <span>{uniform.name}</span>
              {uniform.type === "color" ? <div className="color-field"><input type="color" value={String(uniform.value)} onChange={(event) => apply(() => engine.updateShaderAsset(shader.id, { uniforms: shader.uniforms.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item) }))} /><code>{String(uniform.value).toUpperCase()}</code></div> : <input className="plain-number prop-text" value={String(uniform.value)} onChange={(event) => apply(() => engine.updateShaderAsset(shader.id, { uniforms: shader.uniforms.map((item, itemIndex) => itemIndex === index ? { ...item, value: uniform.type === "float" ? Number(event.target.value) : event.target.value } : item) }))} />}
            </div>
          ))}
          {shader.compileError ? <pre className="shader-error">{shader.compileError}</pre> : null}
          <Action onClick={() => apply(() => engine.compileShader(shader.id))}>Compilar shader</Action>
          <Action onClick={() => apply(() => { const id = engine.createMaterial(`Material ${shader.name}`); engine.updateMaterialAsset(id, { kind: "shader", shaderId: shader.id }); })}>Criar material com este shader</Action>
        </Section>
        <Section title="Avançado" defaultOpen={false}><Action danger onClick={() => apply(() => engine.deleteShader(shader.id))}>Excluir shader</Action></Section>
      </>
    );
  }

  if (selection.assetKind === "scripts") {
    const script = asset as unknown as { id: string; name: string; code: string; compileError: string | null };
    return (
      <>
        <Section title="Script">
          <div className="prop-row"><span>Estado</span><code className={`prop-code${script.compileError ? " is-error" : ""}`}>{script.compileError ? "Erro" : "OK"}</code></div>
          <TextArea label="Código" value={script.code} rows={18} onChange={(value) => apply(() => engine.updateScriptAsset(script.id, { code: value }))} />
          {script.compileError ? <pre className="shader-error">{script.compileError}</pre> : null}
          {lastNodeId ? <Action onClick={() => apply(() => engine.addScriptToNode(lastNodeId, script.id))}>Vincular ao nó anterior</Action> : null}
        </Section>
        <Section title="Avançado" defaultOpen={false}><Action danger onClick={() => apply(() => engine.deleteScript(script.id))}>Excluir script</Action></Section>
      </>
    );
  }

  if (selection.assetKind === "models") {
    const model = asset as unknown as ModelAsset;
    const stats = model.stats;
    return (
      <>
        <Section title="Modelo">
          <div className="prop-row"><span>Arquivo</span><code className="prop-code">{model.fileName}</code></div>
          <div className="prop-row"><span>Formato</span><code className="prop-code">{model.format ?? "—"}</code></div>
          {model.dimensions ? <div className="prop-row"><span>Dimensões</span><code className="prop-code">{model.dimensions.map((value) => value.toFixed(2)).join(" × ")} m</code></div> : null}
          {stats ? <>
            <div className="prop-row"><span>Nós</span><code className="prop-code">{stats.nodes}</code></div>
            <div className="prop-row"><span>Malhas</span><code className="prop-code">{stats.meshes}</code></div>
            <div className="prop-row"><span>Triângulos</span><code className="prop-code">{stats.triangles.toLocaleString("pt-BR")}</code></div>
            <div className="prop-row"><span>Materiais</span><code className="prop-code">{stats.materials}</code></div>
            <div className="prop-row"><span>Texturas</span><code className="prop-code">{stats.textures}</code></div>
            <div className="prop-row"><span>Ossos</span><code className="prop-code">{stats.bones}</code></div>
          </> : null}
          {model.animations && model.animations.length > 0 ? <div className="prop-row"><span>Animações</span><code className="prop-code">{model.animations.join(", ")}</code></div> : null}
          <Action onClick={() => apply(() => { engine.addModelNode(selection.id); })}>Criar nó com este modelo</Action>
          <Action onClick={() => apply(() => { engine.setSceneSettings({ skybox: { ...engine.getSceneSettings().skybox, enabled: true, modelAssetId: model.id } }); })}>Usar como skybox</Action>
        </Section>
        <Section title="Scripts do modelo" defaultOpen={Boolean(model.scripts?.length)}>
          <p className="panel-empty">Scripts anexados aqui são copiados para cada nó criado com este modelo.</p>
          {(model.scripts ?? []).map((scriptId) => {
            const script = assets.scripts.find((item) => item.id === scriptId);
            if (!script) return null;
            return (
              <div key={scriptId} className="prop-row">
                <span>{script.name}</span>
                <button type="button" className="panel-close" onClick={() => apply(() => engine.setModelScript(model.id, scriptId, false))} aria-label="Remover script"><IconTrash size={13} /></button>
              </div>
            );
          })}
          {assets.scripts.some((script) => !(model.scripts ?? []).includes(script.id)) ? (
            <div className="prop-row">
              <span>Adicionar</span>
              <SelectBox className="prop-select" value="" placeholder="Selecionar script..." onChange={(next) => { if (next) apply(() => engine.setModelScript(model.id, next, true)); }} options={[{ value: "", label: "Selecionar script..." }, ...assets.scripts.filter((script) => !(model.scripts ?? []).includes(script.id)).map((script) => ({ value: script.id, label: script.name }))]} />
            </div>
          ) : null}
        </Section>
        <Section title="Avançado" defaultOpen={false}><Action danger onClick={() => apply(() => engine.deleteModel(selection.id))}>Excluir modelo</Action></Section>
      </>
    );
  }

  return (
    <>
      <Section title="Áudio">
        <div className="prop-row"><span>Arquivo</span><code className="prop-code">{String((asset as { fileName?: string }).fileName ?? "—")}</code></div>
        <Action onClick={() => apply(() => { engine.addAudioNode(); })}>Criar nó de áudio</Action>
      </Section>
      <Section title="Avançado" defaultOpen={false}><Action danger onClick={() => apply(() => engine.deleteAudioAsset(selection.id))}>Excluir áudio</Action></Section>
    </>
  );
}

/* --------------------------------------------------------- performance */

export function PerformancePanel({ stats, onClose }: { stats: StatsView | null; onClose: () => void }) {
  const [history, setHistory] = useState<number[]>([]);
  useEffect(() => {
    if (stats) setHistory((current) => [...current.slice(-59), Math.min(stats.fps, 144)]);
  }, [stats]);
  const width = 260;
  const height = 52;
  const points = history.map((fps, index) => `${(index / Math.max(history.length - 1, 1)) * width},${height - (fps / 144) * height}`).join(" ");
  return (
    <section className="studio-panel performance">
      <header className="studio-panel__header"><h2>Desempenho</h2><button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Desempenho"><IconClose size={15} /></button></header>
      <div className="perf__fps"><span className="perf__value">{stats?.fps ?? 0}</span><span className="perf__max">/ 144</span></div>
      <div className="perf__graph">
        <span className="perf__axis perf__axis--top">144</span><span className="perf__axis perf__axis--mid">72</span><span className="perf__axis perf__axis--bottom">0</span>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          <defs><linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#42d17a" stopOpacity="0.34" /><stop offset="1" stopColor="#42d17a" stopOpacity="0" /></linearGradient></defs>
          {history.length > 1 ? <><polygon points={`0,${height} ${points} ${width},${height}`} fill="url(#perf-fill)" /><polyline points={points} fill="none" stroke="#42d17a" strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></> : null}
        </svg>
      </div>
      <div className="perf__rows">
        <div className="perf__row"><span>CPU</span><div className="perf__bar"><span style={{ width: `${Math.min(100, ((stats?.cpuMs ?? 0) / 16.7) * 100)}%` }} /></div><em>{stats?.cpuMs ?? 0} ms</em></div>
        <div className="perf__row"><span>Draws</span><div className="perf__bar"><span style={{ width: `${Math.min(100, ((stats?.drawCalls ?? 0) / 300) * 100)}%` }} /></div><em>{stats?.drawCalls ?? 0}</em></div>
        <div className="perf__row"><span>Triângulos</span><div className="perf__bar"><span style={{ width: `${Math.min(100, ((stats?.triangles ?? 0) / 500000) * 100)}%` }} /></div><em>{formatNumber(stats?.triangles ?? 0)}</em></div>
        <div className="perf__memory"><span>Geometrias / texturas</span><em>{stats?.memoryUsed ?? 0} / {stats?.memoryTotal ?? 0}</em></div>
      </div>
    </section>
  );
}

function formatNumber(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}

export function StudioStatusBar({ status, tone, sceneName, workspace, renderer }: { status: string; tone: "ready" | "playing" | "paused"; sceneName: string; workspace: string; renderer: string }) {
  return (
    <footer className="studio-status">
      <span className={`studio-status__dot studio-status__dot--${tone}`} />
      <span className="studio-status__label">{status}</span>
      <div className="studio-status__right"><span>{sceneName}</span><span>{workspace.toUpperCase()}</span><span>{renderer}</span><span>v1.0.0</span></div>
    </footer>
  );
}
