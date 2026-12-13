import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { NodeData, TextureAsset, UIComponent, UIKind } from "../../engine/pro/types";

const DESIGN_WIDTH = 1920;
const DESIGN_HEIGHT = 1080;

interface UIOverlayLayerProps {
  nodes: NodeData[];
  selectedId: string | null;
  textures: TextureAsset[];
  playing: boolean;
  onSelect: (id: string) => void;
  onChangeUI: (id: string, patch: Partial<UIComponent>) => void;
  onMoveNode: (id: string, position: [number, number, number]) => void;
  onUiEvent?: (id: string, event: string) => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function textureUrl(textures: TextureAsset[], id: string | null | undefined): string | null {
  if (!id) return null;
  return textures.find((texture) => texture.id === id)?.dataUrl ?? null;
}

function alignStyle(align: UIComponent["align"]): CSSProperties {
  return { justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center", textAlign: align };
}

function commonStyle(component: UIComponent, rect: Rect): CSSProperties {
  return {
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
    borderRadius: component.kind === "shape" && component.shape === "ellipse" ? "50%" : component.radius,
    border: component.borderWidth > 0 ? `${component.borderWidth}px solid ${component.borderColor}` : "none",
    background: component.background,
    color: component.color,
    opacity: component.opacity,
    fontSize: component.fontSize,
    fontWeight: component.fontWeight,
  };
}

function childRect(parent: Rect, node: NodeData, component: UIComponent): Rect {
  const scaleX = Math.abs(node.transform.scale[0] || 1);
  const scaleY = Math.abs(node.transform.scale[1] || 1);
  const width = component.width * scaleX;
  const height = component.height * scaleY;
  return {
    x: parent.x + (parent.width - width) / 2 + node.transform.position[0] * scaleX,
    y: parent.y + (parent.height - height) / 2 - node.transform.position[1] * scaleY,
    width,
    height,
  };
}

export function UIOverlayLayer({
  nodes, selectedId, textures, playing, onSelect, onChangeUI, onMoveNode, onUiEvent,
}: UIOverlayLayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [clock, setClock] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const bounds = host.getBoundingClientRect();
      setScale(Math.min(bounds.width / DESIGN_WIDTH, bounds.height / DESIGN_HEIGHT));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      setClock(performance.now() / 1000);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const root = nodes.find((node) => node.type === "root");

  const renderNode = (node: NodeData, parentRect: Rect, depth: number): ReactNode => {
    if (!node.visible) return null;
    const component = node.ui;
    if (!component) {
      return node.children.map((id) => {
        const child = byId.get(id);
        return child ? <span key={id}>{renderNode(child, parentRect, depth + 1)}</span> : null;
      });
    }
    const rect = depth === 0 ? childRect(parentRect, node, component) : childRect(parentRect, node, component);
    const selected = selectedId === node.id;
    const isContainer = component.kind === "container";
    const isPanel = component.kind === "panel";
    const canHostChildren = isContainer || isPanel;
    const texture = textureUrl(textures, component.textureId);

    const handlePointerDown = (event: React.PointerEvent) => {
      if (playing && (component.kind === "textfield" || component.kind === "slider" || component.kind === "checkbox" || component.kind === "radio" || component.kind === "scrollbar")) return;
      event.stopPropagation();
      onSelect(node.id);
      if (playing) return;
      const startX = event.clientX;
      const startY = event.clientY;
      const origin = [...node.transform.position] as [number, number, number];
      const target = event.currentTarget as HTMLElement;
      target.setPointerCapture(event.pointerId);
      const move = (moveEvent: PointerEvent) => {
        const dx = (moveEvent.clientX - startX) / scale;
        const dy = (moveEvent.clientY - startY) / scale;
        onMoveNode(node.id, [origin[0] + dx, origin[1] - dy, origin[2]]);
      };
      const up = () => {
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerup", up);
      };
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerup", up);
    };

    let content: ReactNode = null;
    const style: CSSProperties = {
      ...commonStyle(component, rect),
      position: "absolute",
      boxSizing: "border-box",
      overflow: canHostChildren ? "hidden" : "visible",
      display: "flex",
      alignItems: component.kind === "radio" ? "flex-start" : "center",
      flexDirection: component.kind === "radio" ? "column" : "row",
      gap: component.kind === "radio" ? 4 : 0,
      padding: component.kind === "panel" || component.kind === "container" ? 8 : component.kind === "textfield" ? "0 10px" : 0,
      cursor: playing ? "default" : "move",
      userSelect: "none",
      ...alignStyle(component.align),
      outline: selected ? "2px solid #60a5fa" : "none",
      outlineOffset: selected ? 2 : 0,
    };

    if (component.kind === "text") {
      content = <span style={{ whiteSpace: "pre-wrap", lineHeight: 1.25 }}>{component.text}</span>;
    } else if (component.kind === "button") {
      content = <span>{component.text}</span>;
    } else if (component.kind === "image" || component.kind === "sprite" || component.kind === "animation2d") {
      let url = texture;
      if (component.kind === "animation2d" && component.frames.length > 0) {
        const index = playing ? Math.floor(clock * component.frameRate) % component.frames.length : 0;
        url = textureUrl(textures, component.frames[index]);
      }
      content = url ? <img src={url} alt={node.name} draggable={false} style={{ width: "100%", height: "100%", objectFit: component.kind === "sprite" ? "contain" : "cover", borderRadius: "inherit" }} /> : <span style={{ fontSize: 12, color: "#93a4bd" }}>{component.kind === "animation2d" ? "Animação 2D" : node.name}</span>;
    } else if (component.kind === "progress") {
      content = (
        <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", background: "rgba(0,0,0,0.18)" }}>
          <div style={{ width: `${Math.max(0, Math.min(100, ((component.value - component.min) / Math.max(0.001, component.max - component.min)) * 100))}%`, height: "100%", borderRadius: "inherit", background: component.color, transition: playing ? "width 0.15s linear" : "none" }} />
        </div>
      );
    } else if (component.kind === "scrollbar") {
      content = (
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(component.scrollValue * 100)}
          disabled={!playing}
          onChange={(event) => onChangeUI(node.id, { scrollValue: Number(event.target.value) / 100 })}
          style={{ width: "100%", height: component.direction === "vertical" ? "100%" : undefined, accentColor: component.color, writingMode: component.direction === "vertical" ? "vertical-lr" : "horizontal-tb", direction: component.direction === "vertical" ? "rtl" : undefined, pointerEvents: playing ? "auto" : "none" }}
          aria-label={`Rolagem ${node.name}`}
        />
      );
    } else if (component.kind === "textfield") {
      content = (
        <input
          value={component.text}
          disabled={!playing}
          onChange={(event) => onChangeUI(node.id, { text: event.target.value })}
          style={{ width: "100%", border: "none", outline: "none", background: "transparent", color: component.color, fontSize: component.fontSize, textAlign: component.align, pointerEvents: playing ? "auto" : "none" }}
          aria-label={node.name}
        />
      );
    } else if (component.kind === "checkbox") {
      content = (
        <>
          <input
            type="checkbox"
            checked={component.checked}
            disabled={!playing}
            onChange={(event) => onChangeUI(node.id, { checked: event.target.checked })}
            style={{ accentColor: component.color, width: 18, height: 18, pointerEvents: playing ? "auto" : "none" }}
            aria-label={node.name}
          />
          <span style={{ marginLeft: 8 }}>{component.text}</span>
        </>
      );
    } else if (component.kind === "radio") {
      content = component.options.map((option, index) => (
        <label key={`${option}-${index}`} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: component.fontSize, color: component.color }}>
          <input
            type="radio"
            name={node.id}
            checked={component.selected === index}
            disabled={!playing}
            onChange={() => onChangeUI(node.id, { selected: index })}
            style={{ accentColor: component.color, pointerEvents: playing ? "auto" : "none" }}
          />
          {option}
        </label>
      ));
    } else if (component.kind === "slider") {
      content = (
        <>
          <input
            type="range"
            min={component.min}
            max={component.max}
            step={component.step}
            value={component.value}
            disabled={!playing}
            onChange={(event) => onChangeUI(node.id, { value: Number(event.target.value) })}
            style={{ width: "100%", accentColor: component.color, pointerEvents: playing ? "auto" : "none" }}
            aria-label={node.name}
          />
          <code style={{ minWidth: 36, fontSize: 11, color: "#9fb0c8", textAlign: "right" }}>{Math.round(component.value)}</code>
        </>
      );
    } else if (component.kind === "tilemap") {
      const total = Math.max(1, component.tileColumns * component.tileRows);
      const tiles = component.tiles.length ? component.tiles : Array.from({ length: total }, () => 0);
      content = (
        <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: `repeat(${component.tileColumns}, 1fr)`, gridTemplateRows: `repeat(${component.tileRows}, 1fr)` }}>
          {tiles.slice(0, total).map((tile, index) => (
            <span key={index} style={{ background: tile ? component.color : "transparent", border: `1px solid ${tile ? component.color : "rgba(255,255,255,0.06)"}`, opacity: tile ? 0.9 : 1 }} />
          ))}
        </div>
      );
    } else if (component.kind === "shape") {
      content = null;
    } else if ((component.kind === "panel" || component.kind === "container") && !playing) {
      content = <span style={{ position: "absolute", left: 10, top: 8, fontSize: 11, color: "rgba(220,230,245,0.48)", pointerEvents: "none" }}>{node.name}</span>;
    }

    const children = canHostChildren ? node.children.map((id) => {
      const child = byId.get(id);
      return child ? <span key={id}>{renderNode(child, rect, depth + 1)}</span> : null;
    }) : null;

    return (
      <div
        key={node.id}
        role="button"
        tabIndex={-1}
        aria-label={node.name}
        style={style}
        onPointerDown={handlePointerDown}
        onClick={(event) => {
          event.stopPropagation();
          if (playing && component.kind === "button") onUiEvent?.(node.id, "click");
        }}
      >
        {content}
        {children}
      </div>
    );
  };

  const roots = root?.children ?? [];
  return (
    <div ref={hostRef} className={`ui-overlay${playing ? " ui-overlay--playing" : ""}`}>
      <div className="ui-overlay__design" style={{ width: DESIGN_WIDTH, height: DESIGN_HEIGHT, transform: `translate(-50%, -50%) scale(${scale})` }}>
        {roots.map((id) => {
          const node = byId.get(id);
          return node ? <span key={id}>{renderNode(node, { x: 0, y: 0, width: DESIGN_WIDTH, height: DESIGN_HEIGHT }, 0)}</span> : null;
        })}
      </div>
    </div>
  );
}

export function uiResourceLabel(kind: UIKind): string {
  return kind;
}
