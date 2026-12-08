import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { AnimationClip, AnimTrack, Keyframe, TrackProperty } from "../../engine/pro/types";
import { sampleTrack } from "../../engine/pro/AnimationPlayer";
import type { StudioSelection } from "./viewTypes";
import {
  IconBolt,
  IconEdit,
  IconFilm,
  IconPause,
  IconPlay,
  IconPlus,
  IconStop,
  IconTrash,
} from "../icons";

const PROPERTIES: Array<{ property: TrackProperty; label: string }> = [
  { property: "position", label: "Posição" },
  { property: "rotation", label: "Rotação" },
  { property: "scale", label: "Escala" },
  { property: "opacity", label: "Opacidade" },
  { property: "color", label: "Cor" },
  { property: "visible", label: "Visível" },
];

const EASINGS: Array<{ value: Keyframe["easing"]; label: string }> = [
  { value: "linear", label: "Linear" },
  { value: "ease", label: "Suave" },
  { value: "easeIn", label: "Entrada" },
  { value: "easeOut", label: "Saída" },
  { value: "easeInOut", label: "Entrada/saída" },
  { value: "step", label: "Degrau" },
];

const TRACK_LABEL_WIDTH = 220;

interface AnimationStudioProps {
  engine: GameEngine | null;
  clips: AnimationClip[];
  selection: StudioSelection | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
}

function formatTime(time: number): string {
  return `${time.toFixed(2)}s`;
}

function nodeName(engine: GameEngine | null, id: string): string {
  if (!engine) return "Nó";
  const find = (nodes: ReturnType<GameEngine["getTree"]>): string | null => {
    for (const node of nodes) {
      if (node.id === id) return node.name;
      const found = find(node.children);
      if (found) return found;
    }
    return null;
  };
  return find(engine.getTree()) ?? "Nó";
}

function valueLabel(value: Keyframe["value"]): string {
  if (Array.isArray(value)) return value.map((item) => Number(item).toFixed(2)).join(", ");
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "number") return value.toFixed(2);
  return String(value);
}

function numericValue(value: Keyframe["value"]): number {
  if (Array.isArray(value)) return Number(value[0]) || 0;
  if (typeof value === "number") return value;
  return value ? 1 : 0;
}

function curveSamples(track: AnimTrack, duration: number): number[] {
  const values: number[] = [];
  for (let index = 0; index <= 96; index += 1) {
    const sampled = sampleTrack(track, (index / 96) * duration);
    values.push(sampled === null ? 0 : numericValue(sampled));
  }
  return values;
}

function curvePoints(track: AnimTrack, duration: number, width: number, height: number): string {
  if (track.keys.length === 0) return "";
  const values = curveSamples(track, duration);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const span = Math.max(0.0001, max - min);
  return values.map((value, index) => {
    const x = (index / 96) * width;
    const y = height - ((value - min) / span) * height;
    return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}

export function AnimationStudio({ engine, clips, selection, onRefresh, onNotify }: AnimationStudioProps) {
  const [clipId, setClipId] = useState(clips[0]?.id ?? "");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<"dopesheet" | "curves" | "rig">("dopesheet");
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(160);
  const [boneNodeId, setBoneNodeId] = useState<string | null>(null);
  const [selectedBone, setSelectedBone] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef(0);
  const lastFrameRef = useRef(0);
  const clip = clips.find((item) => item.id === clipId) ?? clips[0];
  const selectedTrack = clip?.tracks.find((track) => track.id === selectedTrackId) ?? null;
  const selectedKey = selectedTrack?.keys.find((key) => key.id === selectedKeyId) ?? null;
  const nodeId = selection?.kind === "node" ? selection.id : null;
  const bones = boneNodeId && engine ? engine.getModelBones(boneNodeId) : [];
  const laneWidth = Math.max(360, (clip?.duration ?? 2) * pixelsPerSecond);

  useEffect(() => {
    if (clips.length && !clips.some((item) => item.id === clipId)) setClipId(clips[0].id);
  }, [clips, clipId]);

  useEffect(() => {
    if (!engine || !clip) return;
    engine.setPreviewClip(clip.id);
    setTime(0);
    setPlaying(false);
    setSelectedTrackId(null);
    setSelectedKeyId(null);
  }, [engine, clip?.id]);

  useEffect(() => {
    if (!engine || !clip || !playing) return;
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      setTime((current) => {
        const next = current + delta;
        const wrapped = next > clip.duration ? (clip.loop ? next % Math.max(0.001, clip.duration) : clip.duration) : next;
        engine.setPreviewTime(wrapped);
        if (wrapped >= clip.duration && !clip.loop) setPlaying(false);
        return wrapped;
      });
      animationRef.current = requestAnimationFrame(tick);
    };
    animationRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationRef.current);
  }, [engine, clip, playing]);

  useEffect(() => {
    if (!selection || selection.kind !== "node") return;
    const node = selection.node;
    if (node.mesh?.modelAssetId || node.mesh?.primitive === "model") setBoneNodeId(selection.id);
  }, [selection]);

  const setCurrentTime = (next: number) => {
    if (!clip) return;
    const clamped = Math.max(0, Math.min(clip.duration, next));
    setTime(clamped);
    engine?.setPreviewTime(clamped);
  };

  const addKey = (property: TrackProperty, boneName: string | null = null, targetNodeId: string | null = nodeId) => {
    if (!engine || !clip || !targetNodeId) return;
    engine.setPreviewTime(time);
    engine.addKeyframe(clip.id, targetNodeId, property, boneName);
    onRefresh();
    onNotify(`Keyframe ${property}${boneName ? ` · ${boneName}` : ""} criado`);
  };

  const selectKey = (track: AnimTrack, key: Keyframe) => {
    setSelectedTrackId(track.id);
    setSelectedKeyId(key.id);
    setCurrentTime(key.time);
  };

  const beginKeyDrag = (event: ReactPointerEvent, track: AnimTrack, key: Keyframe) => {
    event.stopPropagation();
    if (!clip) return;
    const startX = event.clientX;
    const startTime = key.time;
    const lane = (event.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    const move = (moveEvent: PointerEvent) => {
      const delta = ((moveEvent.clientX - startX) / lane.width) * clip.duration;
      const next = Math.max(0, Math.min(clip.duration, startTime + delta));
      engine?.updateKeyframe(clip.id, track.id, key.id, { time: Number(next.toFixed(3)) });
      setTime(next);
      onRefresh();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const updateKeyValue = (value: Keyframe["value"]) => {
    if (!engine || !clip || !selectedTrack || !selectedKey) return;
    engine.updateKeyframe(clip.id, selectedTrack.id, selectedKey.id, { value });
    onRefresh();
  };

  const updateKeyTime = (next: number) => {
    if (!engine || !clip || !selectedTrack || !selectedKey) return;
    engine.updateKeyframe(clip.id, selectedTrack.id, selectedKey.id, { time: Math.max(0, Math.min(clip.duration, next)) });
    setTime(next);
    onRefresh();
  };

  const updateKeyEasing = (easing: Keyframe["easing"]) => {
    if (!engine || !clip || !selectedTrack || !selectedKey) return;
    engine.updateKeyframe(clip.id, selectedTrack.id, selectedKey.id, { easing });
    onRefresh();
  };

  const keyValueEditor = () => {
    if (!selectedKey) return <p className="panel-empty">Selecione um keyframe na timeline.</p>;
    const value = selectedKey.value;
    if (Array.isArray(value)) {
      return (
        <div className="anim-value-grid">
          {value.map((item, index) => (
            <label key={index}>{["X", "Y", "Z"][index] ?? index}<input type="number" step={0.01} value={item} onChange={(event) => { const next = [...value]; next[index] = Number(event.target.value); updateKeyValue(next); }} /></label>
          ))}
        </div>
      );
    }
    if (typeof value === "number") return <input type="number" step={0.01} value={value} onChange={(event) => updateKeyValue(Number(event.target.value))} />;
    if (typeof value === "boolean") return <label className="animation-check"><input type="checkbox" checked={value} onChange={(event) => updateKeyValue(event.target.checked)} /> Ativo</label>;
    if (typeof value === "string" && value.startsWith("#")) return <input type="color" value={value} onChange={(event) => updateKeyValue(event.target.value)} />;
    return <input value={String(value)} onChange={(event) => updateKeyValue(event.target.value)} />;
  };

  const trackRows = useMemo(() => {
    if (!clip) return [];
    return clip.tracks.map((track) => ({
      track,
      label: `${nodeName(engine, track.nodeId)} · ${track.boneName ? `${track.boneName} · ` : ""}${PROPERTIES.find((item) => item.property === track.property)?.label ?? track.property}`,
    }));
  }, [clip, engine]);

  useEffect(() => {
    if (view !== "curves" || !clip || selectedTrackId) return;
    const first = clip.tracks[0];
    if (first) {
      setSelectedTrackId(first.id);
      setSelectedKeyId(first.keys[0]?.id ?? null);
    }
  }, [view, clip, selectedTrackId]);

  if (!clip) {
    return (
      <div className="anim-studio anim-studio--empty">
        <IconFilm size={26} />
        <strong>Nenhuma animação nesta cena</strong>
        <p>Crie uma animação para começar a editar keyframes, curvas e rigging.</p>
        <button type="button" className="anim-button" onClick={() => { engine?.createClip(); onRefresh(); }}><IconPlus size={14} /> Criar animação</button>
      </div>
    );
  }

  return (
    <div className="anim-studio">
      <aside className="anim-studio__clips">
        <header><span>Animações</span><button type="button" onClick={() => { engine?.createClip(); onRefresh(); }} title="Nova animação"><IconPlus size={14} /></button></header>
        <div className="anim-studio__clip-list">
          {clips.map((item) => (
            <button key={item.id} type="button" className={`anim-clip${item.id === clip.id ? " is-active" : ""}`} onClick={() => setClipId(item.id)}>
              <IconFilm size={14} /><span>{item.name}</span><small>{item.duration.toFixed(2)}s</small>
            </button>
          ))}
        </div>
        <div className="anim-studio__clip-actions">
          <button type="button" onClick={() => setRenaming((value) => !value)} title="Renomear animação"><IconEdit size={13} /></button>
          <button type="button" onClick={() => { if (window.confirm("Excluir esta animação?")) { engine?.deleteClip(clip.id); onRefresh(); } }} title="Excluir animação"><IconTrash size={13} /></button>
        </div>
        {renaming ? <input className="anim-rename" defaultValue={clip.name} autoFocus onBlur={(event) => { const name = event.target.value.trim(); if (name) { engine?.updateClip(clip.id, { name }); onRefresh(); } setRenaming(false); }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /> : null}
      </aside>
      <section className="anim-studio__main">
        <header className="anim-studio__toolbar">
          <div className="anim-transport">
            <button type="button" className={`anim-icon-btn${playing ? " is-active" : ""}`} onClick={() => setPlaying((value) => !value)} title="Reproduzir animação">{playing ? <IconPause size={15} /> : <IconPlay size={15} />}</button>
            <button type="button" className="anim-icon-btn" onClick={() => { setPlaying(false); setCurrentTime(0); }} title="Parar"><IconStop size={14} /></button>
            <code>{formatTime(time)} / {formatTime(clip.duration)}</code>
          </div>
          <div className="anim-view-tabs">
            <button type="button" className={view === "dopesheet" ? "is-active" : ""} onClick={() => setView("dopesheet")}>Dopesheet</button>
            <button type="button" className={view === "curves" ? "is-active" : ""} onClick={() => setView("curves")}>Curvas</button>
            <button type="button" className={view === "rig" ? "is-active" : ""} onClick={() => setView("rig")}>Rigging</button>
          </div>
          <div className="anim-settings">
            <label>Duração<input type="number" min={0.1} step={0.1} value={clip.duration} onChange={(event) => { engine?.updateClip(clip.id, { duration: Math.max(0.1, Number(event.target.value)) }); onRefresh(); }} /></label>
            <label>FPS<input type="number" min={1} max={120} step={1} value={clip.fps ?? 24} onChange={(event) => { engine?.updateClip(clip.id, { fps: Math.max(1, Number(event.target.value)) }); onRefresh(); }} /></label>
            <label className="animation-check"><input type="checkbox" checked={clip.loop} onChange={(event) => { engine?.updateClip(clip.id, { loop: event.target.checked }); onRefresh(); }} /> Loop</label>
            <label className="animation-check"><input type="checkbox" checked={clip.autoplay} onChange={(event) => { engine?.updateClip(clip.id, { autoplay: event.target.checked }); onRefresh(); }} /> Auto</label>
            <button type="button" className="anim-icon-btn" onClick={() => setPixelsPerSecond((value) => Math.max(60, value - 40))} title="Diminuir zoom">−</button>
            <button type="button" className="anim-icon-btn" onClick={() => setPixelsPerSecond((value) => Math.min(480, value + 40))} title="Aumentar zoom">+</button>
          </div>
        </header>
        <div className="anim-add-keys">
          <span>Keyframe rápido:</span>
          {PROPERTIES.map((item) => (
            <button key={item.property} type="button" className="anim-button" disabled={!nodeId} onClick={() => addKey(item.property)}>+ {item.label}</button>
          ))}
          {!nodeId ? <span className="anim-add-keys__hint">Selecione um nó para criar keyframes.</span> : bones.length > 0 ? <span className="anim-add-keys__hint">Rig: selecione um osso em Rigging para animar.</span> : <span className="anim-add-keys__hint">Dica: clique duas vezes na faixa para inserir um keyframe.</span>}
        </div>
        {view === "rig" ? (
          <div className="anim-rig">
            <div className="anim-rig__models">
              <h3>Esqueleto</h3>
              <select value={boneNodeId ?? ""} onChange={(event) => { setBoneNodeId(event.target.value || null); setSelectedBone(null); }}>
                <option value="">Selecionar modelo...</option>
                {engine?.getSceneNodes().filter((node) => node.mesh?.modelAssetId).map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}
              </select>
              {bones.length === 0 ? <p className="panel-empty">Selecione um modelo com esqueleto para listar os ossos.</p> : (
                <div className="anim-rig__bones">
                  {bones.map((bone) => (
                    <button key={bone.name} type="button" className={`anim-bone${selectedBone === bone.name ? " is-active" : ""}`} style={{ paddingLeft: 10 + bone.depth * 14 }} onClick={() => setSelectedBone(bone.name)}>
                      <IconBolt size={12} />{bone.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="anim-rig__editor">
              <h3>{selectedBone ? `Osso: ${selectedBone}` : "Rigging e esqueleto"}</h3>
              {selectedBone && boneNodeId ? (
                <>
                  <p className="panel-empty">Crie keyframes diretamente nos ossos. Os valores são lidos do esqueleto carregado e aplicados em tempo real.</p>
                  <div className="anim-rig__actions">
                    {PROPERTIES.filter((item) => item.property !== "opacity" && item.property !== "color").map((item) => (
                      <button key={item.property} type="button" className="anim-button" onClick={() => addKey(item.property, selectedBone)}>+ {item.label}</button>
                    ))}
                  </div>
                </>
              ) : <p className="panel-empty">Escolha um osso para adicionar keyframes de rotação, posição e escala.</p>}
            </div>
          </div>
        ) : view === "curves" ? (
          <div className="anim-curves">
            <div className="anim-curves__tracks">
              {trackRows.length === 0 ? <p className="panel-empty">Adicione um keyframe para visualizar curvas.</p> : trackRows.map(({ track, label }) => (
                <button key={track.id} type="button" className={selectedTrackId === track.id ? "is-active" : ""} onClick={() => { setSelectedTrackId(track.id); setSelectedKeyId(track.keys[0]?.id ?? null); }}>{label}</button>
              ))}
            </div>
            <div className="anim-curves__canvas">
              {selectedTrack ? (
                <svg viewBox={`0 0 ${Math.max(320, laneWidth)} 180`} preserveAspectRatio="none">
                  <path d={curvePoints(selectedTrack, clip.duration, Math.max(320, laneWidth), 180)} fill="none" stroke="#3b82f6" strokeWidth={2} />
                  {selectedTrack.keys.map((key) => {
                    const values = curveSamples(selectedTrack, clip.duration);
                    const numeric = numericValue(key.value);
                    const min = Math.min(...values, 0);
                    const max = Math.max(...values, 1);
                    const x = (key.time / Math.max(0.001, clip.duration)) * Math.max(320, laneWidth);
                    const y = 180 - ((numeric - min) / Math.max(0.0001, max - min)) * 180;
                    return <circle key={key.id} cx={x} cy={y} r={selectedKeyId === key.id ? 6 : 4} fill={selectedKeyId === key.id ? "#fff" : "#60a5fa"} stroke="#1d4ed8" onClick={() => selectKey(selectedTrack, key)} />;
                  })}
                </svg>
              ) : <p className="panel-empty">Selecione uma faixa para editar a curva.</p>}
            </div>
          </div>
        ) : (
          <div className="anim-timeline" ref={timelineRef}>
            <div className="anim-ruler" style={{ marginLeft: TRACK_LABEL_WIDTH }}>
              <div className="anim-ruler__ticks" style={{ width: laneWidth }} onClick={(event) => { const bounds = event.currentTarget.getBoundingClientRect(); setCurrentTime(((event.clientX - bounds.left) / bounds.width) * clip.duration); }}>
                {Array.from({ length: Math.floor(clip.duration * 4) + 1 }, (_, index) => {
                  const t = index / 4;
                  return <span key={t} style={{ left: `${(t / Math.max(0.001, clip.duration)) * 100}%` }}>{t % 1 === 0 ? `${t}s` : ""}</span>;
                })}
                <i style={{ left: `${(time / Math.max(0.001, clip.duration)) * 100}%` }} />
              </div>
            </div>
            <div className="anim-tracks">
              {trackRows.length === 0 ? <p className="panel-empty">Nenhuma faixa. Selecione um nó e use “Keyframe rápido”.</p> : trackRows.map(({ track, label }) => (
                <div key={track.id} className={`anim-track${selectedTrackId === track.id ? " is-active" : ""}`}>
                  <button type="button" className="anim-track__label" onClick={() => { setSelectedTrackId(track.id); setSelectedKeyId(null); }}>
                    <span>{label}</span><small>{track.keys.length} keys</small>
                  </button>
                  <div className="anim-track__lane" style={{ width: laneWidth }} onDoubleClick={(event) => { const bounds = event.currentTarget.getBoundingClientRect(); const next = ((event.clientX - bounds.left) / bounds.width) * clip.duration; setCurrentTime(next); addKey(track.property, track.boneName ?? null, track.nodeId); }}>
                    <div className="anim-track__line" />
                    {track.keys.map((key) => (
                      <button
                        key={key.id}
                        type="button"
                        className={`anim-key${selectedKeyId === key.id ? " is-selected" : ""}`}
                        style={{ left: `${(key.time / Math.max(0.001, clip.duration)) * 100}%` }}
                        title={`${formatTime(key.time)} · ${valueLabel(key.value)}`}
                        onClick={(event) => { event.stopPropagation(); selectKey(track, key); }}
                        onPointerDown={(event) => beginKeyDrag(event, track, key)}
                      />
                    ))}
                    <i className="anim-playhead" style={{ left: `${(time / Math.max(0.001, clip.duration)) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <footer className="anim-inspector">
          {selectedKey && selectedTrack ? (
            <>
              <div className="anim-inspector__title"><IconBolt size={13} /> Keyframe <code>{formatTime(selectedKey.time)}</code></div>
              <label>Tempo<input type="number" step={0.01} min={0} max={clip.duration} value={selectedKey.time} onChange={(event) => updateKeyTime(Number(event.target.value))} /></label>
              <label>Interpolação<select value={selectedKey.easing} onChange={(event) => updateKeyEasing(event.target.value as Keyframe["easing"])}>{EASINGS.map((easing) => <option key={easing.value} value={easing.value}>{easing.label}</option>)}</select></label>
              <div className="anim-inspector__value"><span>Valor</span>{keyValueEditor()}</div>
              <button type="button" className="anim-icon-btn" onClick={() => { engine?.removeKeyframe(clip.id, selectedTrack.id, selectedKey.id); setSelectedKeyId(null); onRefresh(); }} title="Excluir keyframe"><IconTrash size={13} /></button>
            </>
          ) : <span className="anim-inspector__hint">Selecione um keyframe para editar tempo, interpolação e valor manualmente.</span>}
        </footer>
      </section>
    </div>
  );
}
