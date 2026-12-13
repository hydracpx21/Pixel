import { useEffect, useState } from "react";
import type { GameEngine } from "../engine/pro/GameEngine";
import type { TerrainBrushMode } from "../engine/pro/types";
import type { StudioSelection } from "../components/studio/viewTypes";
import { IconLayers, IconPlus, IconRefresh, IconTrash } from "../components/icons";

const MODES: Array<{ id: TerrainBrushMode; label: string; hint: string }> = [
  { id: "raise", label: "Elevar", hint: "Adiciona altura sob o pincel." },
  { id: "lower", label: "Escavar", hint: "Remove altura sob o pincel." },
  { id: "smooth", label: "Suavizar", hint: "Aproxima os vértices da média vizinha." },
  { id: "flatten", label: "Nivelar", hint: "Nivela os vértices na altura do cursor." },
];

interface TerrainPanelProps {
  engine: GameEngine | null;
  selection: StudioSelection | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
}

export function TerrainPanel({ engine, selection, onRefresh, onNotify }: TerrainPanelProps) {
  const [mode, setMode] = useState<TerrainBrushMode>("raise");
  const [radius, setRadius] = useState(6);
  const [strength, setStrength] = useState(0.45);
  const [active, setActive] = useState(false);

  const terrains = (engine?.getSceneNodes() ?? []).filter((node) => node.terrain && node.mesh?.primitive === "terrain");
  const selectedTerrain = selection?.kind === "node" && selection.node.terrain ? selection.node : terrains[0] ?? null;
  const terrain = selectedTerrain?.terrain ?? null;

  useEffect(() => {
    if (!active) return;
    engine?.setTerrainBrush({ mode, radius, strength });
  }, [active, engine, mode, radius, strength]);

  useEffect(() => () => engine?.setTerrainBrush(null), [engine]);

  const toggle = () => {
    const next = !active;
    setActive(next);
    engine?.setTerrainBrush(next ? { mode, radius, strength } : null);
    onNotify(next ? "Pincel de terreno ativo — arraste sobre o terreno" : "Pincel de terreno desativado");
  };

  const addTerrain = () => {
    const id = engine?.addPrimitive("terrain");
    if (!id) return;
    engine?.updateTerrain(id, { size: 40, segments: 96, height: 5 });
    engine?.selectNode(id);
    onRefresh();
    onNotify("Terreno criado");
  };

  const regenerate = () => {
    if (!engine || !selectedTerrain) return;
    engine.updateTerrain(selectedTerrain.id, { seed: Math.floor(Math.random() * 9999) });
    onRefresh();
    onNotify("Terreno regenerado");
  };

  const clearSculpt = () => {
    if (!engine || !selectedTerrain) return;
    if (engine.clearTerrainSculpt(selectedTerrain.id)) {
      onRefresh();
      onNotify("Escultura removida");
    }
  };

  return (
    <div className="re-terrain">
      <div className="re-terrain__top">
        <div className="re-terrain__modes">
          {MODES.map((item) => (
            <button key={item.id} type="button" className={`re-terrain__mode${mode === item.id ? " is-active" : ""}`} onClick={() => setMode(item.id)} title={item.hint}>
              {item.label}
            </button>
          ))}
        </div>
        <button type="button" className={`re-btn ${active ? "re-btn--danger" : "re-btn--primary"}`} onClick={toggle}>
          {active ? "Parar pincel" : "Ativar pincel"}
        </button>
      </div>

      <div className="re-terrain__body">
        <div className="re-terrain__sliders">
          <label>
            <span>Raio <b>{radius.toFixed(1)}</b></span>
            <input type="range" min={1} max={40} step={0.5} value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
          </label>
          <label>
            <span>Intensidade <b>{strength.toFixed(2)}</b></span>
            <input type="range" min={0.02} max={1} step={0.01} value={strength} onChange={(event) => setStrength(Number(event.target.value))} />
          </label>
          <p className="re-terrain__hint">
            {active ? "Arraste com o botão esquerdo sobre o terreno. Use o botão direito para orbitar." : MODES.find((item) => item.id === mode)?.hint}
          </p>
        </div>

        <div className="re-terrain__info">
          {terrains.length === 0 ? (
            <div className="re-terrain__empty">
              <IconLayers size={26} />
              <p>Nenhum terreno nesta cena.</p>
              <button type="button" className="re-btn re-btn--primary" onClick={addTerrain}><IconPlus size={14} /> Adicionar terreno</button>
            </div>
          ) : (
            <>
              <div className="re-terrain__list">
                {terrains.map((node) => (
                  <button key={node.id} type="button" className={`re-terrain__item${node.id === selectedTerrain?.id ? " is-active" : ""}`} onClick={() => { engine?.selectNode(node.id); onRefresh(); }}>
                    <IconLayers size={14} />
                    <span>{node.name}</span>
                    <small>{node.terrain?.segments}×{node.terrain?.segments}</small>
                  </button>
                ))}
              </div>
              {terrain ? (
                <div className="re-terrain__stats">
                  <span>Grade <b>{terrain.segments}×{terrain.segments}</b></span>
                  <span>Tamanho <b>{terrain.size}m</b></span>
                  <span>Altura base <b>{terrain.height}m</b></span>
                  <span>Esculpido <b>{terrain.heights ? "sim" : "não"}</b></span>
                </div>
              ) : null}
              <div className="re-terrain__actions">
                <button type="button" className="re-btn re-btn--ghost" onClick={regenerate}><IconRefresh size={13} /> Regenerar</button>
                <button type="button" className="re-btn re-btn--ghost" onClick={clearSculpt} disabled={!terrain?.heights}><IconTrash size={13} /> Limpar escultura</button>
                <button type="button" className="re-btn re-btn--ghost" onClick={addTerrain}><IconPlus size={13} /> Novo terreno</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
