import type { NodeData, TextureAsset, UIComponent } from "../engine/pro/types";

const DESIGN_WIDTH = 1920;
const DESIGN_HEIGHT = 1080;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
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

function roundRect(ctx: CanvasRenderingContext2D, rect: Rect, radius: number) {
  const r = Math.max(0, Math.min(radius, rect.width / 2, rect.height / 2));
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, r);
}

function drawText(ctx: CanvasRenderingContext2D, text: string, rect: Rect, component: UIComponent) {
  if (!text) return;
  ctx.save();
  ctx.fillStyle = component.color;
  ctx.font = `${component.fontWeight} ${component.fontSize}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = component.align === "left" ? "left" : component.align === "right" ? "right" : "center";
  const x = component.align === "left" ? rect.x + 6 : component.align === "right" ? rect.x + rect.width - 6 : rect.x + rect.width / 2;
  const lines = text.split("\n");
  const lineHeight = component.fontSize * 1.25;
  const start = rect.y + rect.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => ctx.fillText(line, x, start + index * lineHeight));
  ctx.restore();
}

function drawImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, rect: Rect, contain: boolean) {
  const imageAspect = image.naturalWidth / image.naturalHeight;
  const boxAspect = rect.width / rect.height;
  let x = rect.x;
  let y = rect.y;
  let width = rect.width;
  let height = rect.height;
  if (contain) {
    if (imageAspect > boxAspect) {
      height = rect.width / imageAspect;
      y = rect.y + (rect.height - height) / 2;
    } else {
      width = rect.height * imageAspect;
      x = rect.x + (rect.width - width) / 2;
    }
  } else {
    if (imageAspect > boxAspect) {
      width = rect.height * imageAspect;
      x = rect.x - (width - rect.width) / 2;
    } else {
      height = rect.width / imageAspect;
      y = rect.y - (height - rect.height) / 2;
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  ctx.drawImage(image, x, y, width, height);
  ctx.restore();
}

function drawComponent(
  ctx: CanvasRenderingContext2D,
  component: UIComponent,
  rect: Rect,
  alpha: number,
  images: Map<string, HTMLImageElement>,
  textures: TextureAsset[],
) {
  const textureId = component.kind === "animation2d" && component.frames.length > 0 ? component.frames[0] : component.textureId;
  const texture = textureId ? textures.find((item) => item.id === textureId) : undefined;
  const image = texture ? images.get(texture.dataUrl) : undefined;
  ctx.save();
  ctx.globalAlpha = alpha;

  if (component.kind === "sprite" || component.kind === "image" || component.kind === "animation2d") {
    if (image) {
      drawImage(ctx, image, rect, component.kind === "sprite");
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      roundRect(ctx, rect, component.radius);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (component.background && component.background !== "transparent") {
    ctx.fillStyle = component.background;
    if (component.kind === "shape" && component.shape === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width / 2, rect.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      roundRect(ctx, rect, component.radius);
      ctx.fill();
    }
  }

  if (component.borderWidth > 0) {
    ctx.strokeStyle = component.borderColor;
    ctx.lineWidth = component.borderWidth;
    if (component.kind === "shape" && component.shape === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width / 2, rect.height / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      roundRect(ctx, rect, component.radius);
      ctx.stroke();
    }
  }

  if (component.kind === "text" || component.kind === "button" || component.kind === "textfield") {
    drawText(ctx, component.text, rect, component);
  } else if (component.kind === "progress") {
    const range = Math.max(0.001, component.max - component.min);
    const ratio = Math.max(0, Math.min(1, (component.value - component.min) / range));
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    roundRect(ctx, rect, component.radius);
    ctx.fill();
    ctx.fillStyle = component.color;
    roundRect(ctx, { ...rect, width: rect.width * ratio }, component.radius);
    ctx.fill();
  } else if (component.kind === "tilemap") {
    const columns = Math.max(1, component.tileColumns);
    const rows = Math.max(1, component.tileRows);
    const total = columns * rows;
    const tiles = component.tiles.length ? component.tiles : Array.from({ length: total }, () => 0);
    const tileWidth = rect.width / columns;
    const tileHeight = rect.height / rows;
    for (let index = 0; index < total; index += 1) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const tileRect = { x: rect.x + column * tileWidth, y: rect.y + row * tileHeight, width: tileWidth, height: tileHeight };
      if (tiles[index]) {
        ctx.fillStyle = component.color;
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillRect(tileRect.x, tileRect.y, tileRect.width, tileRect.height);
        ctx.globalAlpha = alpha;
      }
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      ctx.strokeRect(tileRect.x, tileRect.y, tileRect.width, tileRect.height);
    }
  } else if (component.kind === "scrollbar") {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    roundRect(ctx, rect, component.radius);
    ctx.fill();
    ctx.fillStyle = component.color;
    if (component.direction === "vertical") {
      const thumb = Math.max(12, rect.height * 0.28);
      roundRect(ctx, { ...rect, y: rect.y + (rect.height - thumb) * component.scrollValue, height: thumb }, component.radius);
    } else {
      const thumb = Math.max(12, rect.width * 0.28);
      roundRect(ctx, { ...rect, x: rect.x + (rect.width - thumb) * component.scrollValue, width: thumb }, component.radius);
    }
    ctx.fill();
  } else if (component.kind === "checkbox") {
    const size = Math.min(18, rect.height);
    roundRect(ctx, { x: rect.x + 2, y: rect.y + (rect.height - size) / 2, width: size, height: size }, 4);
    ctx.strokeStyle = component.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, component.text, { ...rect, x: rect.x + size + 10, width: rect.width - size - 10 }, { ...component, align: "left" });
  } else if (component.kind === "radio") {
    component.options.forEach((option, index) => {
      const y = rect.y + index * (rect.height / Math.max(1, component.options.length));
      ctx.beginPath();
      ctx.arc(rect.x + 7, y + 9, 7, 0, Math.PI * 2);
      ctx.strokeStyle = component.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (component.selected === index) {
        ctx.beginPath();
        ctx.arc(rect.x + 7, y + 9, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = component.color;
        ctx.fill();
      }
      drawText(ctx, option, { x: rect.x + 20, y, width: rect.width - 20, height: rect.height / Math.max(1, component.options.length) }, { ...component, align: "left" });
    });
  } else if (component.kind === "slider") {
    const range = Math.max(0.001, component.max - component.min);
    const ratio = Math.max(0, Math.min(1, (component.value - component.min) / range));
    const centerY = rect.y + rect.height / 2;
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(rect.x, centerY - 2, rect.width, 4);
    ctx.fillStyle = component.color;
    ctx.fillRect(rect.x, centerY - 2, rect.width * ratio, 4);
  }

  ctx.restore();
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export async function captureUiThumbnail(nodes: NodeData[], textures: TextureAsset[], width = 640, height = 360): Promise<string | null> {
  const root = nodes.find((node) => node.type === "root");
  if (!root || !root.children.length) return null;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const textureIds = new Set<string>();
  nodes.forEach((node) => {
    if (node.ui?.textureId) textureIds.add(node.ui.textureId);
    node.ui?.frames.forEach((frame) => textureIds.add(frame));
  });
  const urls = textures.filter((texture) => textureIds.has(texture.id)).map((texture) => texture.dataUrl);
  const loaded = await Promise.all([...new Set(urls)].map((url) => loadImage(url)));
  const images = new Map<string, HTMLImageElement>();
  [...new Set(urls)].forEach((url, index) => {
    const image = loaded[index];
    if (image) images.set(url, image);
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  const offsetX = (width - DESIGN_WIDTH * scale) / 2;
  const offsetY = (height - DESIGN_HEIGHT * scale) / 2;
  ctx.fillStyle = "#0b1018";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  const parentRect: Rect = { x: 0, y: 0, width: DESIGN_WIDTH, height: DESIGN_HEIGHT };
  const drawNode = (node: NodeData, parent: Rect, alpha: number) => {
    if (!node.visible || !node.ui) return;
    const component = node.ui;
    const rect = childRect(parent, node, component);
    const nextAlpha = alpha * component.opacity;
    drawComponent(ctx, component, rect, nextAlpha, images, textures);
    if (component.kind === "panel" || component.kind === "container") {
      node.children.forEach((id) => {
        const child = byId.get(id);
        if (child) drawNode(child, rect, nextAlpha);
      });
    }
  };

  root.children.forEach((id) => {
    const node = byId.get(id);
    if (node) drawNode(node, parentRect, 1);
  });
  ctx.restore();
  return canvas.toDataURL("image/jpeg", 0.76);
}
