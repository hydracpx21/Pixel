import type { AnimTrack, Keyframe, TrackProperty } from "./types";

const ease = (t: number): number => t * t * (3 - 2 * t);

export function sampleTrack(track: AnimTrack, time: number): Keyframe["value"] | null {
  const keys = [...track.keys].sort((a, b) => a.time - b.time);
  if (keys.length === 0) return null;
  if (time <= keys[0].time) return keys[0].value;
  if (time >= keys[keys.length - 1].time) return keys[keys.length - 1].value;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (time < a.time || time > b.time) continue;
    if (b.easing === "step") return a.value;
    const span = Math.max(0.0001, b.time - a.time);
    let t = (time - a.time) / span;
    if (b.easing === "ease") t = ease(t);
    if (Array.isArray(a.value) && Array.isArray(b.value)) {
      return a.value.map((value, index) => value + ((b.value as number[])[index] - value) * t);
    }
    if (typeof a.value === "number" && typeof b.value === "number") {
      return a.value + (b.value - a.value) * t;
    }
    if (typeof a.value === "string" && typeof b.value === "string") {
      return lerpColor(a.value, b.value, t);
    }
    return t < 1 ? a.value : b.value;
  }
  return keys[keys.length - 1].value;
}

export function lerpColor(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const mix = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${mix(pa[0], pb[0])}${mix(pa[1], pb[1])}${mix(pa[2], pb[2])}`;
}

export function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function keyDefault(property: TrackProperty, source: [number, number, number] | string | boolean | number): Keyframe["value"] {
  if (property === "visible") return Boolean(source);
  if (property === "color") return String(source);
  if (property === "opacity") return Number(source);
  return [...(source as [number, number, number])];
}
