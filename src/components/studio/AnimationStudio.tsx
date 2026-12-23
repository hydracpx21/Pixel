import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type {
  AnimationClip,
  AnimationTree,
  AnimationTreeParameterType,
  AnimationTreeState,
  AnimationTreeTransition,
  AnimTrack,
  BoneTransform,
  Keyframe,
  TrackProperty,
} from "../../engine/pro/types";
import { SelectBox } from "./SelectBox";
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
  const [view, setView] = useState<"dopesheet" | "curves" | "rig" | "tree">("dopesheet");
  const [tree, setTree] = useState<AnimationTree | null>(null);
  const [treePreview, setTreePreview] = useState(false);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [selectedTransitionId, setSelectedTransitionId] = useState<string | null>(null);
  const [treeFrom, setTreeFrom] = useState("");
  const [treeTo, setTreeTo] = useState("");
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(160);
  const [boneNodeId, setBoneNodeId] = useState<string | null>(null);
  const [selectedBone, setSelectedBone] = useState<string | null>(null);
  const [boneTransform, setBoneTransform] = useState<BoneTransform | null>(null);
  const [rigTab, setRigTab] = useState<"bones" | "weights" | "poses">("bones");
  const [weightMode, setWeightMode] = useState<"add" | "subtract" | "normalize">("add");
  const [weightRadius, setWeightRadius] = useState(0.08);
  const [weightStrength, setWeightStrength] = useState(0.5);
  const [weightActive, setWeightActive] = useState(false);
  const [poseName, setPoseName] = useState("Nova pose");
  const [renaming, setRenaming] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef(0);
  const lastFrameRef = useRef(0);
  const clip = clips.find((item) => item.id === clipId) ?? clips[0];
  const selectedTrack = clip?.tracks.find((track) => track.id === selectedTrackId) ?? null;
  const selectedKey = selectedTrack?.keys.find((key) => key.id === selectedKeyId) ?? null;
  const treeState = tree?.states.find((state) => state.id === selectedStateId) ?? null;
  const treeTransition = tree?.transitions.find((transition) => transition.id === selectedTransitionId) ?? null;
  const treeParameter = tree?.parameters.find((parameter) => parameter.id === treeTransition?.parameterId) ?? null;
  const nodeId = selection?.kind === "node" ? selection.id : null;
  const bones = boneNodeId && engine ? engine.getModelBones(boneNodeId) : [];
  const poses = boneNodeId && engine ? engine.getPoses().filter((pose) => pose.nodeId === boneNodeId) : [];
  const skinInfo = boneNodeId && engine ? engine.getSkinInfo(boneNodeId) : { meshes: 0, vertices: 0, bones: 0 };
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
    setTree(engine?.getAnimationTree() ?? null);
    setSelectedStateId(null);
    setSelectedTransitionId(null);
    setTreeFrom("");
    setTreeTo("");
  }, [engine, clip?.id]);

  useEffect(() => {
    if (view === "tree" || !treePreview) return;
    engine?.setPreviewTree(false);
    setTreePreview(false);
  }, [engine, view, treePreview]);

  useEffect(() => () => engine?.setPreviewTree(false), [engine]);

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

  useEffect(() => {
    setBoneTransform(boneNodeId && selectedBone && engine ? engine.getBoneTransform(boneNodeId, selectedBone) : null);
  }, [engine, boneNodeId, selectedBone, clips]);

  useEffect(() => {
    if (view !== "rig" && weightActive) {
      engine?.setWeightPaint(null);
      setWeightActive(false);
    }
  }, [engine, view, weightActive]);

  useEffect(() => () => engine?.setWeightPaint(null), [engine]);

  const setCurrentTime = (next: number) => {
    if (!clip) return;
    const clamped = Math.max(0, Math.min(clip.duration, next));
    setTime(clamped);
    engine?.setPreviewTime(clamped);
  };

  const refreshTree = () => {
    setTree(engine?.getAnimationTree() ?? null);
    onRefresh();
  };

  const createTree = () => {
    if (!clip) return;
    const id = engine?.addAnimationTreeState(clip.id, clip.name) ?? null;
    refreshTree();
    setSelectedStateId(id);
  };

  const addTreeState = () => {
    if (!clip) return;
    const id = engine?.addAnimationTreeState(clip.id, clip.name) ?? null;
    refreshTree();
    setSelectedStateId(id);
  };

  const updateTreeState = (id: string, patch: Partial<Omit<AnimationTreeState, "id">>) => {
    engine?.updateAnimationTreeState(id, patch);
    refreshTree();
  };

  const updateTreeTransition = (id: string, patch: Partial<Omit<AnimationTreeTransition, "id">>) => {
    engine?.updateAnimationTreeTransition(id, patch);
    refreshTree();
  };

  const beginStateDrag = (event: ReactPointerEvent, state: AnimationTreeState) => {
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const [originX, originY] = state.position;
    const move = (moveEvent: PointerEvent) => {
      const position: [number, number] = [
        Math.max(0, originX + moveEvent.clientX - startX),
        Math.max(0, originY + moveEvent.clientY - startY),
      ];
      engine?.updateAnimationTreeState(state.id, { position });
      setTree((current) => current ? { ...current, states: current.states.map((item) => item.id === state.id ? { ...item, position } : item) } : current);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onRefresh();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const addTreeTransition = () => {
    if (!treeFrom || !treeTo || treeFrom === treeTo) {
      onNotify("Escolha dois estados diferentes para conectar");
      return;
    }
    const id = engine?.addAnimationTreeTransition(treeFrom, treeTo) ?? null;
    refreshTree();
    setSelectedTransitionId(id);
  };

  const toggleTreePreview = () => {
    if (!engine || !tree?.states.length) {
      onNotify("Adicione pelo menos um estado à árvore");
      return;
    }
    const next = !treePreview;
    engine.setPreviewTree(next);
    setTreePreview(next);
  };

  const addTreeParameter = (type: AnimationTreeParameterType) => {
    engine?.addAnimationTreeParameter(type);
    refreshTree();
  };

  const addKey = (property: TrackProperty, boneName: string | null = null, targetNodeId: string | null = nodeId) => {
    if (!engine || !clip || !targetNodeId) return;
    engine.setPreviewTime(time);
    engine.addKeyframe(clip.id, targetNodeId, property, boneName);
    onRefresh();
    onNotify(`Keyframe ${property}${boneName ? ` · ${boneName}` : ""} criado`);
  };

  const updateBone = (patch: Partial<BoneTransform>) => {
    if (!engine || !boneNodeId || !selectedBone) return;
    engine.setBoneTransform(boneNodeId, selectedBone, patch);
    setBoneTransform(engine.getBoneTransform(boneNodeId, selectedBone));
  };

  const createRig = () => {
    if (!engine || !boneNodeId) return;
    if (engine.createHumanoidRig(boneNodeId)) {
      setSelectedBone("Hips");
      onRefresh();
      onNotify("Rig humanoide criado");
    } else {
      onNotify("Não foi possível criar o rig neste modelo");
    }
  };

  const addBone = () => {
    if (!engine || !boneNodeId) return;
    const name = engine.addBone(boneNodeId, selectedBone);
    if (name) {
      setSelectedBone(name);
      onRefresh();
      onNotify(`Osso ${name} criado`);
    }
  };

  const renameBone = () => {
    if (!engine || !boneNodeId || !selectedBone) return;
    const name = window.prompt("Novo nome do osso", selectedBone)?.trim();
    if (!name || name === selectedBone) return;
    if (engine.renameBone(boneNodeId, selectedBone, name)) {
      setSelectedBone(name);
      onRefresh();
      onNotify("Osso renomeado");
    } else {
      onNotify("Não foi possível renomear o osso");
    }
  };

  const deleteBone = () => {
    if (!engine || !boneNodeId || !selectedBone) return;
    if (!window.confirm(`Excluir o osso ${selectedBone}?`)) return;
    if (engine.deleteBone(boneNodeId, selectedBone)) {
      setSelectedBone(null);
      onRefresh();
      onNotify("Osso excluído");
    }
  };

  const toggleWeightPaint = () => {
    if (!engine || !boneNodeId || !selectedBone) return;
    if (weightActive) {
      engine.setWeightPaint(null);
      setWeightActive(false);
      return;
    }
    setWeightActive(true);
    engine.setWeightPaint({ nodeId: boneNodeId, boneName: selectedBone, mode: weightMode, radius: weightRadius, strength: weightStrength });
    onNotify(`Pintando pesos de ${selectedBone} no viewport`);
  };

  const savePose = () => {
    if (!engine || !boneNodeId) return;
    const id = engine.savePose(boneNodeId, poseName);
    if (id) {
      onRefresh();
      onNotify("Pose salva");
    }
  };

  useEffect(() => {
    if (!weightActive || !engine || !boneNodeId || !selectedBone) return;
    engine.setWeightPaint({ nodeId: boneNodeId, boneName: selectedBone, mode: weightMode, radius: weightRadius, strength: weightStrength });
  }, [engine, weightActive, boneNodeId, selectedBone, weightMode, weightRadius, weightStrength]);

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
            <button type="button" className={view === "tree" ? "is-active" : ""} onClick={() => setView("tree")}>Árvore</button>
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
            <button key={item.property} type="button" className="anim-button" disabled={!nodeId && !boneNodeId} onClick={() => addKey(item.property, selectedBone, boneNodeId ?? nodeId)}>+ {item.label}</button>
          ))}
          {!nodeId ? <span className="anim-add-keys__hint">Selecione um nó para criar keyframes.</span> : bones.length > 0 ? <span className="anim-add-keys__hint">Rig: selecione um osso em Rigging para animar.</span> : <span className="anim-add-keys__hint">Dica: clique duas vezes na faixa para inserir um keyframe.</span>}
        </div>
        {view === "rig" ? (
          <div className="anim-rig anim-rig--pro">
            <aside className="anim-rig__models">
              <h3>Modelo e esqueleto</h3>
              <SelectBox
                value={boneNodeId ?? ""}
                onChange={(next) => { setBoneNodeId(next || null); setSelectedBone(null); }}
                placeholder="Selecionar modelo..."
                options={[{ value: "", label: "Selecionar modelo..." }, ...(engine?.getSceneNodes().filter((node) => node.mesh?.modelAssetId).map((node) => ({ value: node.id, label: node.name })) ?? [])]}
              />
              {!boneNodeId ? <p className="panel-empty">Selecione um modelo com malha para editar o esqueleto.</p> : (
                <>
                  <div className="anim-rig__stats">
                    <span>{bones.length} ossos</span>
                    <span>{skinInfo.meshes} malhas com skin</span>
                    <span>{skinInfo.vertices} vértices</span>
                  </div>
                  <div className="anim-rig__create">
                    {bones.length === 0 ? <button type="button" className="anim-button" onClick={createRig}>Criar rig humanoide</button> : null}
                    <button type="button" className="anim-button" onClick={addBone}>+ Osso</button>
                    <button type="button" className="anim-button" onClick={() => { engine?.normalizeSkinWeights(boneNodeId); onRefresh(); onNotify("Pesos normalizados"); }}>Normalizar pesos</button>
                    <button type="button" className="anim-button" onClick={() => { engine?.resetModelPose(boneNodeId); setBoneTransform(null); onRefresh(); onNotify("Pose restaurada"); }}>Resetar pose</button>
                  </div>
                  {bones.length === 0 ? <p className="panel-empty">Sem ossos. Crie um rig humanoide ou adicione um osso.</p> : (
                    <div className="anim-rig__bones">
                      {bones.map((bone) => (
                        <button key={bone.name} type="button" className={`anim-bone${selectedBone === bone.name ? " is-active" : ""}`} style={{ paddingLeft: 10 + bone.depth * 14 }} onClick={() => setSelectedBone(bone.name)}>
                          <IconBolt size={12} />{bone.name}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </aside>
            <section className="anim-rig__editor">
              <div className="anim-rig__tabs">
                <button type="button" className={rigTab === "bones" ? "is-active" : ""} onClick={() => setRigTab("bones")}>Bones</button>
                <button type="button" className={rigTab === "weights" ? "is-active" : ""} onClick={() => setRigTab("weights")}>Pesos</button>
                <button type="button" className={rigTab === "poses" ? "is-active" : ""} onClick={() => setRigTab("poses")}>Poses</button>
              </div>
              {selectedBone && boneNodeId ? (
                <>
                  {rigTab === "bones" ? (
                    <div className="anim-rig__bone-editor">
                      <div className="anim-rig__bone-head">
                        <h3>{selectedBone}</h3>
                        <div className="anim-rig__bone-actions">
                          <button type="button" onClick={renameBone}>Renomear</button>
                          <button type="button" onClick={addBone}>Filho</button>
                          <button type="button" className="is-danger" onClick={deleteBone}>Excluir</button>
                        </div>
                      </div>
                      <p className="panel-empty">Transformação local do osso. Alterações são aplicadas na malha em tempo real.</p>
                      {(["position", "rotation", "scale"] as const).map((property) => (
                        <div key={property} className="anim-rig__transform">
                          <strong>{property === "position" ? "Posição" : property === "rotation" ? "Rotação (°)" : "Escala"}</strong>
                          {[0, 1, 2].map((axis) => (
                            <label key={axis}>
                              {["X", "Y", "Z"][axis]}
                              <input
                                type="number"
                                step={property === "scale" ? 0.01 : 0.5}
                                value={(boneTransform?.[property] ?? [0, 0, 0])[axis] ?? (property === "scale" ? 1 : 0)}
                                onChange={(event) => {
                                  const current = [...(boneTransform?.[property] ?? (property === "scale" ? [1, 1, 1] : [0, 0, 0]))] as [number, number, number];
                                  current[axis] = Number(event.target.value);
                                  updateBone({ [property]: current });
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      ))}
                      <div className="anim-rig__key-actions">
                        {(["position", "rotation", "scale"] as const).map((property) => (
                          <button key={property} type="button" className="anim-button" onClick={() => addKey(property, selectedBone, boneNodeId)}>+ Keyframe {property === "position" ? "posição" : property === "rotation" ? "rotação" : "escala"}</button>
                        ))}
                        <button type="button" className="anim-button" onClick={() => { engine?.resetBoneTransform(boneNodeId, selectedBone); setBoneTransform(engine?.getBoneTransform(boneNodeId, selectedBone) ?? null); onRefresh(); }}>Resetar osso</button>
                      </div>
                    </div>
                  ) : rigTab === "weights" ? (
                    <div className="anim-rig__weights">
                      <h3>Weight Painting · {selectedBone}</h3>
                      <p className="panel-empty">Pinte no viewport 3D para distribuir o peso deste osso. Use adicionar, remover ou normalizar.</p>
                      <div className="anim-rig__stats">
                        <span>{skinInfo.meshes} malhas</span>
                        <span>{skinInfo.vertices} vértices</span>
                        <span>{skinInfo.bones} ossos no skin</span>
                      </div>
                      <label>Modo
                        <SelectBox value={weightMode} onChange={(next) => setWeightMode(next as typeof weightMode)} options={[{ value: "add", label: "Adicionar" }, { value: "subtract", label: "Remover" }, { value: "normalize", label: "Normalizar" }]} />
                      </label>
                      <label>Raio <input type="range" min={0.005} max={0.5} step={0.005} value={weightRadius} onChange={(event) => setWeightRadius(Number(event.target.value))} /><code>{Math.round(weightRadius * 100)}%</code></label>
                      <label>Força <input type="range" min={0.01} max={1} step={0.01} value={weightStrength} onChange={(event) => setWeightStrength(Number(event.target.value))} /><code>{weightStrength.toFixed(2)}</code></label>
                      <div className="anim-rig__key-actions">
                        <button type="button" className={`anim-button${weightActive ? " is-active" : ""}`} onClick={toggleWeightPaint}>{weightActive ? "Parar pintura" : "Pintar no viewport"}</button>
                        <button type="button" className="anim-button" onClick={() => { engine?.normalizeSkinWeights(boneNodeId); onRefresh(); onNotify("Pesos normalizados"); }}>Normalizar todos</button>
                      </div>
                    </div>
                  ) : (
                    <div className="anim-rig__poses">
                      <h3>Poses personalizadas</h3>
                      <div className="anim-rig__pose-save">
                        <input value={poseName} onChange={(event) => setPoseName(event.target.value)} placeholder="Nome da pose" />
                        <button type="button" className="anim-button" onClick={savePose}>Salvar pose</button>
                      </div>
                      {poses.length === 0 ? <p className="panel-empty">Nenhuma pose salva para este modelo.</p> : (
                        <div className="anim-rig__pose-list">
                          {poses.map((pose) => (
                            <div key={pose.id} className="anim-rig__pose">
                              <button type="button" onClick={() => { engine?.applyPose(boneNodeId, pose.id); setBoneTransform(engine?.getBoneTransform(boneNodeId, selectedBone) ?? null); onRefresh(); onNotify(`Pose ${pose.name} aplicada`); }}>{pose.name}</button>
                              <button type="button" className="is-danger" onClick={() => { engine?.deletePose(pose.id); onRefresh(); }}>Excluir</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : <p className="panel-empty">Escolha um osso no esqueleto para editar transformação, pesos ou poses.</p>}
            </section>
          </div>
        ) : view === "tree" ? (
          <div className="anim-tree">
            <div className="anim-tree__canvas">
              {!tree || tree.states.length === 0 ? (
                <div className="anim-tree__empty">
                  <IconBolt size={24} />
                  <strong>Árvore de animação vazia</strong>
                  <p>Crie estados a partir das animações e conecte transições manuais, como no AnimationTree da Godot.</p>
                  <button type="button" className="anim-button" onClick={createTree}><IconPlus size={13} /> Criar árvore com {clip.name}</button>
                </div>
              ) : (
                <>
                  <svg className="anim-tree__wires" width="100%" height="100%" aria-hidden="true">
                    <defs>
                      <marker id="anim-tree-arrow" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto">
                        <path d="M0,0 L10,4 L0,8 Z" fill="#5aa2ff" />
                      </marker>
                    </defs>
                    {tree.transitions.map((transition) => {
                      const from = tree.states.find((state) => state.id === transition.from);
                      const to = tree.states.find((state) => state.id === transition.to);
                      if (!from || !to) return null;
                      const x1 = from.position[0] + 74;
                      const y1 = from.position[1] + 30;
                      const x2 = to.position[0] + 74;
                      const y2 = to.position[1] + 30;
                      return (
                        <g key={transition.id} onClick={() => { setSelectedTransitionId(transition.id); setSelectedStateId(null); }} className="anim-tree__wire">
                          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#5aa2ff" strokeWidth={2} markerEnd="url(#anim-tree-arrow)" />
                          <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} fill="#8fbfff" fontSize="10" textAnchor="middle">
                            {transition.condition === "auto" ? "automático" : `${tree.parameters.find((parameter) => parameter.id === transition.parameterId)?.name ?? "?"} ${transition.compare} ${String(transition.value)}`}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                  {tree.states.map((state) => {
                    const stateClip = clips.find((item) => item.id === state.clipId);
                    return (
                      <button
                        key={state.id}
                        type="button"
                        className={`anim-tree__state${selectedStateId === state.id ? " is-selected" : ""}${tree.startStateId === state.id ? " is-start" : ""}`}
                        style={{ left: state.position[0], top: state.position[1] }}
                        onPointerDown={(event) => beginStateDrag(event, state)}
                        onClick={() => { setSelectedStateId(state.id); setSelectedTransitionId(null); }}
                      >
                        <strong>{state.name}</strong>
                        <small>{stateClip?.name ?? "Animação ausente"}</small>
                        {tree.startStateId === state.id ? <i>início</i> : null}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
            <aside className="anim-tree__side">
              <header className="anim-tree__head">
                <div><strong>AnimationTree</strong><small>Estados, transições e parâmetros</small></div>
                <div className="anim-tree__head-actions">
                  <button type="button" className={`anim-button${treePreview ? " is-active" : ""}`} onClick={toggleTreePreview}>{treePreview ? "Parar prévia" : "Visualizar"}</button>
                  <button type="button" className="anim-button" onClick={addTreeState}><IconPlus size={12} /> Estado</button>
                </div>
              </header>
              <label className="animation-check"><input type="checkbox" checked={tree?.enabled ?? true} onChange={(event) => { engine?.updateAnimationTree({ enabled: event.target.checked }); refreshTree(); }} /> Ativa no play</label>
              {treeState && tree ? (
                <section className="anim-tree__panel">
                  <h3>Estado selecionado</h3>
                  <label>Nome<input value={treeState.name} onChange={(event) => updateTreeState(treeState.id, { name: event.target.value })} /></label>
                  <label>Animação<SelectBox value={treeState.clipId} options={clips.map((item) => ({ value: item.id, label: item.name }))} onChange={(next) => updateTreeState(treeState.id, { clipId: next })} /></label>
                  <label>Velocidade<input type="number" min={0} max={8} step={0.05} value={treeState.speed} onChange={(event) => updateTreeState(treeState.id, { speed: Number(event.target.value) })} /></label>
                  <div className="anim-tree__row">
                    <button type="button" className="anim-button" disabled={tree.startStateId === treeState.id} onClick={() => { engine?.setAnimationTreeStart(treeState.id); refreshTree(); }}>Definir início</button>
                    <button type="button" className="anim-button is-danger" onClick={() => { if (window.confirm(`Excluir o estado ${treeState.name}?`)) { engine?.removeAnimationTreeState(treeState.id); setSelectedStateId(null); refreshTree(); } }}><IconTrash size={12} /> Excluir</button>
                  </div>
                </section>
              ) : null}
              {treeTransition && tree ? (
                <section className="anim-tree__panel">
                  <h3>Transição</h3>
                  <p className="anim-tree__path">{tree.states.find((state) => state.id === treeTransition.from)?.name} → {tree.states.find((state) => state.id === treeTransition.to)?.name}</p>
                  <label>Duração (s)<input type="number" min={0} max={10} step={0.05} value={treeTransition.duration} onChange={(event) => updateTreeTransition(treeTransition.id, { duration: Number(event.target.value) })} /></label>
                  <label>Condição<SelectBox value={treeTransition.condition} options={[{ value: "auto", label: "Automática (fim da animação)" }, { value: "bool", label: "Booleano" }, { value: "float", label: "Float" }, { value: "trigger", label: "Trigger" }]} onChange={(next) => updateTreeTransition(treeTransition.id, { condition: next as AnimationTreeTransition["condition"] })} /></label>
                  {treeTransition.condition !== "auto" ? (
                    <label>Parâmetro<SelectBox value={treeTransition.parameterId ?? ""} options={[{ value: "", label: "Selecionar..." }, ...tree.parameters.map((parameter) => ({ value: parameter.id, label: parameter.name }))]} onChange={(next) => updateTreeTransition(treeTransition.id, { parameterId: next || null })} /></label>
                  ) : null}
                  {treeTransition.condition === "bool" || treeTransition.condition === "float" ? (
                    <label>Comparação<SelectBox value={treeTransition.compare} options={[{ value: "==", label: "Igual" }, { value: "!=", label: "Diferente" }, { value: ">", label: "Maior" }, { value: ">=", label: "Maior ou igual" }, { value: "<", label: "Menor" }, { value: "<=", label: "Menor ou igual" }]} onChange={(next) => updateTreeTransition(treeTransition.id, { compare: next as AnimationTreeTransition["compare"] })} /></label>
                  ) : null}
                  {treeTransition.condition === "bool" || treeParameter?.type === "float" ? (
                    treeTransition.condition === "bool" ? (
                      <label className="animation-check"><input type="checkbox" checked={Boolean(treeTransition.value)} onChange={(event) => updateTreeTransition(treeTransition.id, { value: event.target.checked })} /> Valor esperado</label>
                    ) : (
                      <label>Valor<input type="number" step={0.1} value={Number(treeTransition.value)} onChange={(event) => updateTreeTransition(treeTransition.id, { value: Number(event.target.value) })} /></label>
                    )
                  ) : null}
                  <button type="button" className="anim-button is-danger" onClick={() => { engine?.removeAnimationTreeTransition(treeTransition.id); setSelectedTransitionId(null); refreshTree(); }}><IconTrash size={12} /> Excluir transição</button>
                </section>
              ) : null}
              <section className="anim-tree__panel">
                <h3>Parâmetros</h3>
                {tree?.parameters.length ? tree.parameters.map((parameter) => (
                  <div key={parameter.id} className="anim-tree__param">
                    <input value={parameter.name} onChange={(event) => { engine?.updateAnimationTreeParameter(parameter.id, { name: event.target.value }); refreshTree(); }} />
                    <SelectBox value={parameter.type} options={[{ value: "bool", label: "Bool" }, { value: "float", label: "Float" }, { value: "trigger", label: "Trigger" }]} onChange={(next) => { engine?.updateAnimationTreeParameter(parameter.id, { type: next as AnimationTreeParameterType }); refreshTree(); }} />
                    {parameter.type === "float" ? (
                      <input type="number" step={0.1} value={Number(parameter.value)} onChange={(event) => { engine?.setAnimationTreeParameterValue(parameter.id, Number(event.target.value)); refreshTree(); }} />
                    ) : parameter.type === "bool" ? (
                      <input type="checkbox" checked={Boolean(parameter.value)} onChange={(event) => { engine?.setAnimationTreeParameterValue(parameter.id, event.target.checked); refreshTree(); }} />
                    ) : (
                      <button type="button" className="anim-button" onClick={() => { engine?.triggerAnimationTreeParameter(parameter.id); refreshTree(); }}>Disparar</button>
                    )}
                    <button type="button" className="anim-tree__trash" onClick={() => { engine?.removeAnimationTreeParameter(parameter.id); refreshTree(); }} aria-label="Excluir parâmetro"><IconTrash size={12} /></button>
                  </div>
                )) : <p className="panel-empty">Nenhum parâmetro. Crie um booleano, float ou trigger.</p>}
                <div className="anim-tree__row">
                  <button type="button" className="anim-button" onClick={() => addTreeParameter("bool")}>+ Bool</button>
                  <button type="button" className="anim-button" onClick={() => addTreeParameter("float")}>+ Float</button>
                  <button type="button" className="anim-button" onClick={() => addTreeParameter("trigger")}>+ Trigger</button>
                </div>
              </section>
              <section className="anim-tree__panel">
                <h3>Conectar estados</h3>
                <label>De<SelectBox value={treeFrom} options={[{ value: "", label: "Selecionar..." }, ...(tree?.states.map((state) => ({ value: state.id, label: state.name })) ?? [])]} onChange={setTreeFrom} /></label>
                <label>Para<SelectBox value={treeTo} options={[{ value: "", label: "Selecionar..." }, ...(tree?.states.map((state) => ({ value: state.id, label: state.name })) ?? [])]} onChange={setTreeTo} /></label>
                <button type="button" className="anim-button" onClick={addTreeTransition}><IconPlus size={12} /> Criar transição</button>
              </section>
            </aside>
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
              <label>Interpolação<SelectBox value={selectedKey.easing} onChange={(next) => updateKeyEasing(next as Keyframe["easing"])} options={EASINGS.map((easing) => ({ value: easing.value, label: easing.label }))} /></label>
              <div className="anim-inspector__value"><span>Valor</span>{keyValueEditor()}</div>
              <button type="button" className="anim-icon-btn" onClick={() => { engine?.removeKeyframe(clip.id, selectedTrack.id, selectedKey.id); setSelectedKeyId(null); onRefresh(); }} title="Excluir keyframe"><IconTrash size={13} /></button>
            </>
          ) : <span className="anim-inspector__hint">Selecione um keyframe para editar tempo, interpolação e valor manualmente.</span>}
        </footer>
      </section>
    </div>
  );
}
