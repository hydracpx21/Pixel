export type GeneratorKind = "checker" | "gradient" | "noise" | "grid" | "mountains" | "sky";

export interface GeneratedTexture {
  dataUrl: string;
  width: number;
  height: number;
}

const canvasToDataUrl = (canvas: HTMLCanvasElement): string => canvas.toDataURL("image/png");

export function generateTexture(
  kind: GeneratorKind,
  colorA: string,
  colorB: string,
  size = 512,
): GeneratedTexture {
  const canvas = document.createElement("canvas");
  const width = kind === "sky" ? 512 : size;
  const height = kind === "mountains" ? Math.round(size * 0.45) : kind === "sky" ? 288 : size;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { dataUrl: "", width, height };

  if (kind === "checker") {
    const cell = Math.max(8, Math.floor(size / 8));
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) | 0) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x, y, cell, cell);
      }
    }
  } else if (kind === "gradient") {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (kind === "noise") {
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, width, height);
    const a = hexToRgb(colorA);
    const b = hexToRgb(colorB);
    const image = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < image.data.length; i += 4) {
      const t = Math.random();
      image.data[i] = a.r + (b.r - a.r) * t;
      image.data[i + 1] = a.g + (b.g - a.g) * t;
      image.data[i + 2] = a.b + (b.b - a.b) * t;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  } else if (kind === "grid") {
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = colorB;
    ctx.lineWidth = Math.max(1, size / 128);
    const step = size / 8;
    for (let x = 0; x <= width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (kind === "mountains") {
    ctx.clearRect(0, 0, width, height);
    const layers = [
      { color: mixHex(colorA, colorB, 0.35), base: height * 0.32, amp: height * 0.26, peaks: 5 },
      { color: mixHex(colorA, colorB, 0.65), base: height * 0.52, amp: height * 0.28, peaks: 4 },
      { color: colorB, base: height * 0.72, amp: height * 0.22, peaks: 3 },
    ];
    layers.forEach((layer, index) => {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, layer.base);
      for (let i = 0; i <= layer.peaks * 2; i += 1) {
        const x = (i / (layer.peaks * 2)) * width;
        const up = i % 2 === 0;
        const y = up ? layer.base - layer.amp * (0.45 + ((i * 7 + index * 13) % 10) / 18) : layer.base + layer.amp * 0.12;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    });
  } else {
    // sky
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, colorA);
    grad.addColorStop(0.62, mixHex(colorA, colorB, 0.7));
    grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    for (let i = 0; i < 22; i += 1) {
      ctx.beginPath();
      ctx.arc((i * 97) % width, (i * 53) % (height * 0.55), 14 + ((i * 13) % 16), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255, 247, 210, 0.55)";
    ctx.beginPath();
    ctx.arc(width * 0.82, height * 0.2, width * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  return { dataUrl: canvasToDataUrl(canvas), width, height };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const value = Number.parseInt(full || "000000", 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca.r + (cb.r - ca.r) * t);
  const g = Math.round(ca.g + (cb.g - ca.g) * t);
  const bl = Math.round(ca.b + (cb.b - ca.b) * t);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
