import { useEffect, useState, type ReactNode } from "react";
import type { EngineStats, SelectionInfo, TreeNode } from "../../engine/PixelEngine";
import { TransformFields, type TransformPatch } from "./TransformFields";
import {
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconCube,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconLayers,
  IconLock,
  IconSearch,
  IconSun,
} from "../icons";

/* ---------------- Hierarchy ---------------- */

function nodeIcon(type: TreeNode["type"]) {
  switch (type) {
    case "light":
      return <IconSun size={15} />;
    case "mesh":
      return <IconCube size={15} />;
    case "group":
    case "root":
      return <IconFolder size={15} />;
    case "camera":
      return <IconLayers size={15} />;
    default:
      return <IconLayers size={15} />;
  }
}

function matches(node: TreeNode, term: string): boolean {
  if (!term) return true;
  if (node.name.toLowerCase().includes(term)) return true;
  return node.children.some((child) => matches(child, term));
}

interface HierarchyProps {
  tree: TreeNode;
  selectedId: string | null;
  expanded: Set<string>;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string) => void;
  onToggleVisible: (id: string, visible: boolean) => void;
  onClose: () => void;
}

export function HierarchyPanel({
  tree,
  selectedId,
  expanded,
  onToggleExpand,
  onSelect,
  onToggleVisible,
  onClose,
}: HierarchyProps) {
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLowerCase();

  const renderNode = (node: TreeNode, depth: number): ReactNode => {
    if (!matches(node, term)) return null;
    const isOpen = term ? true : expanded.has(node.id);
    return (
      <div key={node.id}>
        <div
          className={`tree-row${selectedId === node.id ? " is-selected" : ""}${node.visible ? "" : " is-hidden"}`}
          style={{ paddingLeft: 8 + depth * 14 }}
          onClick={() => onSelect(node.id)}
        >
          {node.expandable ? (
            <button
              type="button"
              className={`tree-row__chevron${isOpen ? " is-open" : ""}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleExpand(node.id);
              }}
              aria-label={isOpen ? "Recolher" : "Expandir"}
            >
              <IconChevronRight size={13} />
            </button>
          ) : (
            <span className="tree-row__chevron" />
          )}
          <span className={`tree-row__icon tree-row__icon--${node.type}`}>{nodeIcon(node.type)}</span>
          <span className="tree-row__name">{node.name}</span>
          <button
            type="button"
            className="tree-row__eye"
            onClick={(event) => {
              event.stopPropagation();
              onToggleVisible(node.id, !node.visible);
            }}
            aria-label={node.visible ? "Ocultar" : "Mostrar"}
            title={node.visible ? "Ocultar" : "Mostrar"}
          >
            {node.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
          </button>
        </div>
        {node.expandable && isOpen ? <div>{node.children.map((child) => renderNode(child, depth + 1))}</div> : null}
      </div>
    );
  };

  return (
    <section className="studio-panel hierarchy">
      <header className="studio-panel__header">
        <h2>Cena</h2>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Cena">
          <IconClose size={15} />
        </button>
      </header>
      <div className="hierarchy__filter">
        <IconSearch size={15} />
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filtrar nós..."
          aria-label="Filtrar nós"
        />
        {filter ? (
          <button type="button" onClick={() => setFilter("")} aria-label="Limpar filtro">
            <IconClose size={12} />
          </button>
        ) : null}
      </div>
      <div className="hierarchy__tree">{renderNode(tree, 0)}</div>
    </section>
  );
}

/* ---------------- Manipulate ---------------- */

interface ManipulateProps {
  selection: SelectionInfo | null;
  space: "world" | "local";
  snap: boolean;
  snapStep: number;
  onSpace: (space: "world" | "local") => void;
  onSnap: (enabled: boolean) => void;
  onSnapStep: (step: number) => void;
  onTransform: (patch: TransformPatch) => void;
  onClose: () => void;
}

export function ManipulatePanel({
  selection,
  space,
  snap,
  snapStep,
  onSpace,
  onSnap,
  onSnapStep,
  onTransform,
  onClose,
}: ManipulateProps) {
  const [open, setOpen] = useState(true);

  return (
    <section className="studio-panel manipulate">
      <header className="studio-panel__header">
        <h2>Manipulação 3D</h2>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Manipulação">
          <IconClose size={15} />
        </button>
      </header>

      <div className="manipulate__options">
        <div className="manipulate__row">
          <span>Espaço:</span>
          <select value={space} onChange={(event) => onSpace(event.target.value as "world" | "local")}>
            <option value="world">Global</option>
            <option value="local">Local</option>
          </select>
        </div>
        <div className="manipulate__row">
          <span>Snap:</span>
          <label className="mini-check">
            <input type="checkbox" checked={snap} onChange={() => onSnap(!snap)} />
            <span />
          </label>
          <select value={snapStep} onChange={(event) => onSnapStep(Number(event.target.value))} disabled={!snap}>
            {[0.1, 0.25, 0.5, 1].map((step) => (
              <option key={step} value={step}>
                {step}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button type="button" className="section-toggle" onClick={() => setOpen((value) => !value)}>
        <IconChevronDown size={14} className={open ? "" : "is-collapsed"} />
        Transformação
      </button>

      {open ? (
        selection ? (
          <TransformFields selection={selection} onChange={onTransform} />
        ) : (
          <p className="panel-empty">Selecione um objeto na cena.</p>
        )
      ) : null}
    </section>
  );
}

/* ---------------- Inspector ---------------- */

function InspectorSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="inspector-section">
      <button type="button" className="section-toggle" onClick={() => setOpen((value) => !value)}>
        <IconChevronDown size={14} className={open ? "" : "is-collapsed"} />
        {title}
      </button>
      {open ? <div className="inspector-section__body">{children}</div> : null}
    </div>
  );
}

interface InspectorProps {
  selection: SelectionInfo | null;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onTransform: (patch: TransformPatch) => void;
  onLight: (patch: { color?: string; intensity?: number; angle?: number; shadows?: boolean }) => void;
  onEnvironment: (patch: { energy?: number; skyColor?: string; fogNear?: number; fogFar?: number }) => void;
  onMaterial: (color: string) => void;
  onFov: (fov: number) => void;
  onVisible: (visible: boolean) => void;
  onClose: () => void;
}

export function InspectorPanel({
  selection,
  canBack,
  canForward,
  onBack,
  onForward,
  onTransform,
  onLight,
  onEnvironment,
  onMaterial,
  onFov,
  onVisible,
  onClose,
}: InspectorProps) {
  const [filter, setFilter] = useState("");
  const [locked, setLocked] = useState(false);
  const term = filter.trim().toLowerCase();
  const show = (title: string) => !term || title.toLowerCase().includes(term);

  return (
    <section className="studio-panel inspector">
      <header className="studio-panel__header">
        <h2>Inspetor</h2>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Inspetor">
          <IconClose size={15} />
        </button>
      </header>

      <div className="inspector__object">
        <span className="inspector__object-icon">{selection ? <IconCube size={16} /> : null}</span>
        <strong>{selection?.name ?? "Nenhum objeto"}</strong>
        <div className="inspector__nav">
          <button type="button" onClick={onBack} disabled={!canBack} aria-label="Seleção anterior">
            <IconChevronRight size={14} className="flip" />
          </button>
          <button type="button" onClick={onForward} disabled={!canForward} aria-label="Próxima seleção">
            <IconChevronRight size={14} />
          </button>
          <button
            type="button"
            className={locked ? "is-active" : ""}
            onClick={() => setLocked((value) => !value)}
            aria-label={locked ? "Desbloquear edição" : "Bloquear edição"}
            title={locked ? "Desbloquear edição" : "Bloquear edição"}
          >
            <IconLock size={14} />
          </button>
        </div>
      </div>

      <div className="inspector__filter">
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filtrar propriedades..."
          aria-label="Filtrar propriedades"
        />
      </div>

      <div className="inspector__scroll">
        {!selection ? (
          <p className="panel-empty">Selecione um objeto na cena para editar suas propriedades.</p>
        ) : (
          <>
            {show("Transformação") ? (
              <InspectorSection title="Transformação">
                <TransformFields selection={selection} disabled={locked} onChange={onTransform} />
              </InspectorSection>
            ) : null}

            {selection.light && show("Luz") ? (
              <InspectorSection title="Luz">
                <div className="prop-row">
                  <span>Cor</span>
                  <div className="color-field">
                    <input
                      type="color"
                      value={selection.light.color}
                      disabled={locked}
                      onChange={(event) => onLight({ color: event.target.value })}
                    />
                    <code>{selection.light.color.toUpperCase()}</code>
                  </div>
                </div>
                <div className="prop-row">
                  <span>Intensidade</span>
                  <div className="slider-field">
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.1}
                      value={selection.light.intensity}
                      disabled={locked}
                      onChange={(event) => onLight({ intensity: Number(event.target.value) })}
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={selection.light.intensity}
                      disabled={locked}
                      onChange={(event) => onLight({ intensity: Number(event.target.value) })}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <span>Ângulo</span>
                  <div className="slider-field">
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.1}
                      value={selection.light.angle}
                      disabled={locked}
                      onChange={(event) => onLight({ angle: Number(event.target.value) })}
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={selection.light.angle}
                      disabled={locked}
                      onChange={(event) => onLight({ angle: Number(event.target.value) })}
                    />
                  </div>
                </div>
                <div className="prop-row">
                  <span>Sombras</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selection.light.shadows}
                    className={`toggle toggle--sm${selection.light.shadows ? " is-on" : ""}`}
                    onClick={() => !locked && onLight({ shadows: !selection.light?.shadows })}
                  >
                    <span className="toggle__thumb" />
                  </button>
                </div>
              </InspectorSection>
            ) : null}

            {selection.materialColor && show("Material") ? (
              <InspectorSection title="Material">
                <div className="prop-row">
                  <span>Cor</span>
                  <div className="color-field">
                    <input
                      type="color"
                      value={selection.materialColor}
                      disabled={locked}
                      onChange={(event) => onMaterial(event.target.value)}
                    />
                    <code>{selection.materialColor.toUpperCase()}</code>
                  </div>
                </div>
              </InspectorSection>
            ) : null}

            {(selection.environment || selection.light) && show("Ambiente") ? (
              <InspectorSection title="Ambiente">
                {selection.environment ? (
                  <>
                    <div className="prop-row">
                      <span>Energia</span>
                      <div className="slider-field">
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={selection.environment.energy}
                          disabled={locked}
                          onChange={(event) => onEnvironment({ energy: Number(event.target.value) })}
                        />
                        <input
                          type="number"
                          step={0.05}
                          value={selection.environment.energy}
                          disabled={locked}
                          onChange={(event) => onEnvironment({ energy: Number(event.target.value) })}
                        />
                      </div>
                    </div>
                    <div className="prop-row">
                      <span>Cor do Céu</span>
                      <div className="color-field">
                        <input
                          type="color"
                          value={selection.environment.skyColor}
                          disabled={locked}
                          onChange={(event) => onEnvironment({ skyColor: event.target.value })}
                        />
                        <code>{selection.environment.skyColor.toUpperCase()}</code>
                      </div>
                    </div>
                    {selection.type === "fog" ? (
                      <>
                        <div className="prop-row">
                          <span>Início</span>
                          <input
                            type="number"
                            className="plain-number"
                            value={selection.environment.fogNear}
                            disabled={locked}
                            onChange={(event) => onEnvironment({ fogNear: Number(event.target.value) })}
                          />
                        </div>
                        <div className="prop-row">
                          <span>Fim</span>
                          <input
                            type="number"
                            className="plain-number"
                            value={selection.environment.fogFar}
                            disabled={locked}
                            onChange={(event) => onEnvironment({ fogFar: Number(event.target.value) })}
                          />
                        </div>
                      </>
                    ) : null}
                  </>
                ) : (
                  <p className="panel-empty">Selecione Sky, Névoa ou Cena Principal.</p>
                )}
              </InspectorSection>
            ) : null}

            {selection.camera && show("Câmera") ? (
              <InspectorSection title="Câmera">
                <div className="prop-row">
                  <span>Campo de visão</span>
                  <div className="slider-field">
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={1}
                      value={selection.camera.fov}
                      disabled={locked}
                      onChange={(event) => onFov(Number(event.target.value))}
                    />
                    <input
                      type="number"
                      step={1}
                      value={selection.camera.fov}
                      disabled={locked}
                      onChange={(event) => onFov(Number(event.target.value))}
                    />
                  </div>
                </div>
              </InspectorSection>
            ) : null}

            {show("Avançado") ? (
              <InspectorSection title="Avançado" defaultOpen={false}>
                <div className="prop-row">
                  <span>ID</span>
                  <code className="prop-code">{selection.id}</code>
                </div>
                <div className="prop-row">
                  <span>Tipo</span>
                  <code className="prop-code">{selection.type}</code>
                </div>
                <div className="prop-row">
                  <span>Visível</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selection.visible}
                    className={`toggle toggle--sm${selection.visible ? " is-on" : ""}`}
                    onClick={() => !locked && onVisible(!selection.visible)}
                  >
                    <span className="toggle__thumb" />
                  </button>
                </div>
              </InspectorSection>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

/* ---------------- Performance ---------------- */

export function PerformancePanel({ stats, onClose }: { stats: EngineStats | null; onClose: () => void }) {
  const [history, setHistory] = useState<number[]>([]);

  useEffect(() => {
    if (!stats) return;
    setHistory((current) => [...current.slice(-59), Math.min(stats.fps, 144)]);
  }, [stats]);

  const width = 260;
  const height = 52;
  const points = history
    .map((fps, index) => `${(index / Math.max(history.length - 1, 1)) * width},${height - (fps / 144) * height}`)
    .join(" ");

  return (
    <section className="studio-panel performance">
      <header className="studio-panel__header">
        <h2>Desempenho</h2>
        <button type="button" className="panel-close" onClick={onClose} aria-label="Fechar painel Desempenho">
          <IconClose size={15} />
        </button>
      </header>

      <div className="perf__fps">
        <span className="perf__value">{stats?.fps ?? 0}</span>
        <span className="perf__max">/ 120</span>
      </div>
      <div className="perf__graph">
        <span className="perf__axis perf__axis--top">120</span>
        <span className="perf__axis perf__axis--mid">60</span>
        <span className="perf__axis perf__axis--bottom">0</span>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#42d17a" stopOpacity="0.34" />
              <stop offset="1" stopColor="#42d17a" stopOpacity="0" />
            </linearGradient>
          </defs>
          {history.length > 1 ? (
            <>
              <polygon points={`0,${height} ${points} ${width},${height}`} fill="url(#perf-fill)" />
              <polyline points={points} fill="none" stroke="#42d17a" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
            </>
          ) : null}
        </svg>
      </div>

      <div className="perf__rows">
        <div className="perf__row">
          <span>CPU</span>
          <div className="perf__bar">
            <span style={{ width: `${Math.min(100, ((stats?.cpuMs ?? 0) / 16.7) * 100)}%` }} />
          </div>
          <em>{stats?.cpuMs ?? 0} ms</em>
        </div>
        <div className="perf__row">
          <span>GPU</span>
          <div className="perf__bar">
            <span style={{ width: `${Math.min(100, ((stats?.gpuMs ?? 0) / 16.7) * 100)}%` }} />
          </div>
          <em>{stats?.gpuMs ?? 0} ms</em>
        </div>
        <div className="perf__memory">
          <span>Uso de Memória</span>
          <em>
            {stats?.memoryUsed ?? 0} MB / {(stats?.memoryTotal ?? 2048) / 1024} GB
          </em>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Status bar ---------------- */

export function StudioStatusBar({
  status,
  tone,
  sceneName,
  renderer,
}: {
  status: string;
  tone: "ready" | "playing" | "paused";
  sceneName: string;
  renderer: string;
}) {
  return (
    <footer className="studio-status">
      <span className={`studio-status__dot studio-status__dot--${tone}`} />
      <span className="studio-status__label">{status}</span>
      <div className="studio-status__right">
        <span>{sceneName}</span>
        <span>3D</span>
        <span>{renderer}</span>
        <span>v1.0.0</span>
      </div>
    </footer>
  );
}
