import { useState, type ReactNode } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { RenderSettings, SceneSettings, SkySettings, WeatherMode, WeatherSettings } from "../../engine/pro/types";
import { IconBolt, IconCamera, IconCube, IconGear, IconMonitor, IconSun } from "../icons";

const SKY_PRESET_LABELS = { anime: "Anime", amanhecer: "Amanhecer", meiodia: "Meio-dia", entardecer: "Entardecer", noite: "Noite", tempestade: "Tempestade" } as const;

const SKY_PRESET_HINTS: Record<keyof typeof SKY_PRESET_LABELS, string> = {
  anime: "Céu ilustrado com nuvens suaves",
  amanhecer: "Luz quente de início de dia",
  meiodia: "Céu aberto e iluminação neutra",
  entardecer: "Tons alaranjados e sombras longas",
  noite: "Estrelas, lua e azul profundo",
  tempestade: "Nuvens densas, chuva e relâmpagos",
};

function formatSkyTime(time: number): string {
  const hours = Math.floor(time) % 24;
  const minutes = Math.round((time - Math.floor(time)) * 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes === 60 ? 0 : minutes).padStart(2, "0")}`;
}

function applySkyPreset(
  preset: keyof typeof SKY_PRESET_LABELS,
  scene: SceneSettings,
  setScene: (patch: Partial<SceneSettings>) => void,
): void {
  const presets: Record<keyof typeof SKY_PRESET_LABELS, { sky: Partial<SkySettings>; weather: Partial<WeatherSettings> }> = {
    anime: { sky: { animeSky: true, timeOfDay: 10.5, zenithColor: "#1d5cb4", horizonColor: "#dff4ff", groundColor: "#a8d4ee", sunColor: "#fff6cf", cloudColor: "#fffdf4", cloudShadowColor: "#9fbce4", cloudCoverage: 0.52, cloudDensity: 1.35, cloudSpeed: 0.35, cloudScale: 0.025, cloudHeight: 70, cloudThickness: 34, haze: 0.1 }, weather: { mode: "clear", intensity: 0.35 } },
    amanhecer: { sky: { animeSky: false, timeOfDay: 6.2, zenithColor: "#345a8a", horizonColor: "#f0b48c", sunColor: "#ffd0a0", haze: 0.42, cloudCoverage: 0.38 }, weather: { mode: "clear", intensity: 0.35 } },
    meiodia: { sky: { animeSky: false, timeOfDay: 12, zenithColor: "#1e5fa8", horizonColor: "#b9d8ee", sunColor: "#fff2cf", haze: 0.22, cloudCoverage: 0.42 }, weather: { mode: "clear", intensity: 0.4 } },
    entardecer: { sky: { animeSky: false, timeOfDay: 18.1, zenithColor: "#28395f", horizonColor: "#ef8b5b", sunColor: "#ff9d5c", haze: 0.38, cloudCoverage: 0.5 }, weather: { mode: "clear", intensity: 0.45 } },
    noite: { sky: { animeSky: false, timeOfDay: 0.5, zenithColor: "#030816", horizonColor: "#18233b", groundColor: "#080b12", sunColor: "#9fb6ff", moonColor: "#dce6ff", moonIntensity: 0.8, starIntensity: 1.5, haze: 0.12, cloudCoverage: 0.06, cloudDensity: 0.5 }, weather: { mode: "clear", intensity: 0.2 } },
    tempestade: { sky: { animeSky: false, timeOfDay: 15.5, zenithColor: "#202b38", horizonColor: "#596a78", sunColor: "#aab5c2", cloudColor: "#aab5c2", cloudShadowColor: "#6b7887", cloudCoverage: 0.58, cloudDensity: 1.25, cloudSpeed: 1.8, haze: 0.5 }, weather: { mode: "storm", intensity: 1.15, wind: 1.8, lightning: true } },
  };
  const selected = presets[preset];
  setScene({ sky: { ...scene.sky, ...selected.sky }, weather: { ...scene.weather, ...selected.weather } });
}

type SettingsTab = "visao" | "render" | "cena" | "atmosfera" | "fisica";

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: "visao", label: "Visão geral", icon: <IconGear size={15} /> },
  { id: "render", label: "Renderização", icon: <IconMonitor size={15} /> },
  { id: "cena", label: "Cena", icon: <IconCube size={15} /> },
  { id: "atmosfera", label: "Atmosfera", icon: <IconSun size={15} /> },
  { id: "fisica", label: "Física", icon: <IconBolt size={15} /> },
];

function SettingToggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle toggle--sm${checked ? " is-on" : ""}`}
      onClick={onChange}
      disabled={disabled}
    >
      <span className="toggle__thumb" />
    </button>
  );
}

interface ProjectSettingsDialogProps {
  engine: GameEngine | null;
  scene: SceneSettings | null;
  render: RenderSettings | null;
  cover?: string;
  onRefresh: () => void;
  onImportSkybox: () => void;
  onCaptureCover: () => void;
  onClose: () => void;
}

export function ProjectSettingsDialog({ engine, scene, render, cover, onRefresh, onImportSkybox, onCaptureCover, onClose }: ProjectSettingsDialogProps) {
  const [tab, setTab] = useState<SettingsTab>("visao");
  if (!engine || !scene || !render) return <p className="panel-empty">Carregando...</p>;

  const setScene = (patch: Partial<SceneSettings>) => {
    engine.setSceneSettings(patch);
    onRefresh();
  };
  const setRender = (patch: Partial<RenderSettings>) => {
    engine.setRenderSettings(patch);
    onRefresh();
  };
  const projectData = engine.getProjectData();
  const activeScene = projectData.scenes.find((item) => item.id === projectData.activeSceneId);
  const mainScene = projectData.scenes.find((item) => item.id === projectData.mainSceneId);
  const workspace = engine.getWorkspace().toUpperCase();
  const quality = render.pixelRatio <= 0.75 ? "performance" : render.pixelRatio >= 2 ? "quality" : "balanced";

  const applyQuality = (next: "performance" | "balanced" | "quality") => {
    if (next === "performance") setRender({ toneMapping: "none", exposure: 1, shadowType: "basic", pixelRatio: 0.75 });
    else if (next === "balanced") setRender({ toneMapping: "aces", exposure: 1, shadowType: "pcf", pixelRatio: 1 });
    else setRender({ toneMapping: "aces", exposure: 1.05, shadowType: "pcf", pixelRatio: 2 });
  };

  return (
    <div className="project-settings">
      <div className="project-settings__intro">
        <div>
          <span className="project-settings__eyebrow">Projeto</span>
          <h3>{engine.getProjectName() || projectData.name}</h3>
          <p>{activeScene?.name ?? "Cena atual"} · {workspace} · {activeScene?.nodes.length ?? 0} nós</p>
        </div>
        <span className="project-settings__live"><span className="project-settings__live-dot" /> Alterações em tempo real</span>
      </div>

      <div className="project-settings__body">
        <nav className="project-settings__nav" aria-label="Seções das configurações">
          {SETTINGS_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`project-settings__tab${tab === item.id ? " is-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              <span className="project-settings__tab-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="project-settings__content">
          {tab === "visao" ? (
            <div className="settings-tab-panel">
              <section className="settings-cover">
                <div className="settings-cover__preview">
                  {cover ? <img src={cover} alt="Prévia da cena atual" /> : <div className="settings-cover__empty"><IconCamera size={28} /><span>Sem capa capturada</span></div>}
                  <span className="settings-cover__label">Capa do Project Manager</span>
                </div>
                <div className="settings-cover__copy">
                  <span className="settings-card__eyebrow">Prévia da cena</span>
                  <h3>A capa mostra o seu mundo</h3>
                  <p>Capture a cena atual para atualizar o cartão do projeto no Project Manager. A grade e os gizmos ficam de fora.</p>
                  <button type="button" className="btn btn--light btn--sm" onClick={onCaptureCover}><IconCamera size={14} /> Atualizar capa</button>
                </div>
              </section>

              <div className="settings-stat-grid">
                <article className="settings-stat">
                  <span>Cena ativa</span>
                  <strong>{activeScene?.name ?? "Nenhuma"}</strong>
                  <small>{workspace} · {activeScene?.nodes.length ?? 0} nós</small>
                </article>
                <article className="settings-stat">
                  <span>Cena principal</span>
                  <strong>{mainScene?.name ?? "Não definida"}</strong>
                  <small>Ponto de entrada do projeto</small>
                </article>
                <article className="settings-stat">
                  <span>Física</span>
                  <strong>{scene.physicsEnabled ? "Ativa" : "Desligada"}</strong>
                  <small>{scene.physicsIterations} iterações · gravidade {scene.gravity[1].toFixed(1)}</small>
                </article>
                <article className="settings-stat">
                  <span>Renderizador</span>
                  <strong>{engine.getRendererName()}</strong>
                  <small>{render.toneMapping === "none" ? "Sem tone mapping" : render.toneMapping.toUpperCase()} · {render.shadowType.toUpperCase()}</small>
                </article>
              </div>

              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Presets de atmosfera</h4>
                    <p>Aplica céu, cores e clima com um clique.</p>
                  </div>
                  <IconSun size={17} />
                </div>
                <div className="settings-preset-grid">
                  {(Object.keys(SKY_PRESET_LABELS) as Array<keyof typeof SKY_PRESET_LABELS>).map((preset) => (
                    <button key={preset} type="button" className="settings-preset" onClick={() => applySkyPreset(preset, scene, setScene)}>
                      <span className={`settings-preset__swatch settings-preset__swatch--${preset}`} />
                      <span>
                        <strong>{SKY_PRESET_LABELS[preset]}</strong>
                        <small>{SKY_PRESET_HINTS[preset]}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Estado do projeto</h4>
                    <p>Resumo rápido do que está ativo no momento.</p>
                  </div>
                </div>
                <div className="settings-summary">
                  <div><span>Qualidade</span><strong>{render.pixelRatio.toFixed(2)}x</strong></div>
                  <div><span>Sombras</span><strong>{render.shadowType.toUpperCase()}</strong></div>
                  <div><span>Céu</span><strong>{scene.sky.animeSky ? "Anime" : scene.sky.enabled ? "Procedural" : "Desligado"}</strong></div>
                  <div><span>Clima</span><strong>{scene.weather.mode === "clear" ? "Limpo" : scene.weather.mode === "cloudy" ? "Nublado" : scene.weather.mode === "rain" ? "Chuva" : scene.weather.mode === "snow" ? "Neve" : "Tempestade"}</strong></div>
                </div>
              </section>
            </div>
          ) : tab === "render" ? (
            <div className="settings-tab-panel">
              <div className="settings-panel-head">
                <span className="settings-panel-head__icon"><IconMonitor size={18} /></span>
                <div>
                  <h3>Renderização</h3>
                  <p>Controle a qualidade visual e o desempenho do viewport.</p>
                </div>
              </div>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Qualidade da imagem</h4>
                    <p>Mapeamento de tons, exposição, sombras e densidade de pixels.</p>
                  </div>
                </div>
                <div className="settings-field-grid">
                  <label className="settings-field">
                    <span>Mapeamento de tons</span>
                    <select className="prop-select" value={render.toneMapping} onChange={(event) => setRender({ toneMapping: event.target.value as RenderSettings["toneMapping"] })}>
                      <option value="none">Nenhum</option><option value="reinhard">Reinhard</option><option value="aces">ACES</option><option value="neutral">Neutro</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span>Exposição</span>
                    <input type="number" className="plain-number" step={0.05} value={render.exposure} onChange={(event) => setRender({ exposure: Number(event.target.value) })} />
                  </label>
                  <label className="settings-field">
                    <span>Sombras</span>
                    <select className="prop-select" value={render.shadowType} onChange={(event) => setRender({ shadowType: event.target.value as RenderSettings["shadowType"] })}>
                      <option value="basic">Simples</option><option value="pcf">PCF</option><option value="vsm">VSM</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span>Densidade de pixels</span>
                    <input type="number" className="plain-number" min={0.5} max={3} step={0.25} value={render.pixelRatio} onChange={(event) => setRender({ pixelRatio: Math.min(3, Math.max(0.5, Number(event.target.value))) })} />
                  </label>
                </div>
              </section>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Qualidade rápida</h4>
                    <p>Troque o equilíbrio entre nitidez e desempenho.</p>
                  </div>
                </div>
                <div className="settings-quality-grid">
                  <button type="button" className={`settings-quality${quality === "performance" ? " is-active" : ""}`} onClick={() => applyQuality("performance")}><strong>Desempenho</strong><span>0.75x · sombras simples</span></button>
                  <button type="button" className={`settings-quality${quality === "balanced" ? " is-active" : ""}`} onClick={() => applyQuality("balanced")}><strong>Equilibrado</strong><span>1x · PCF · ACES</span></button>
                  <button type="button" className={`settings-quality${quality === "quality" ? " is-active" : ""}`} onClick={() => applyQuality("quality")}><strong>Qualidade</strong><span>2x · PCF · ACES</span></button>
                </div>
              </section>
            </div>
          ) : tab === "cena" ? (
            <div className="settings-tab-panel">
              <div className="settings-panel-head">
                <span className="settings-panel-head__icon"><IconCube size={18} /></span>
                <div>
                  <h3>Cena</h3>
                  <p>Fundo, iluminação ambiente, névoa e grade do palco.</p>
                </div>
              </div>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Fundo e ambiente</h4>
                    <p>Define a base visual da cena.</p>
                  </div>
                </div>
                <div className="settings-field-grid">
                  <label className="settings-field">
                    <span>Cor de fundo</span>
                    <div className="settings-color"><input type="color" value={scene.background} onChange={(event) => setScene({ background: event.target.value })} /><code>{scene.background.toUpperCase()}</code></div>
                  </label>
                  <label className="settings-field">
                    <span>Luz ambiente</span>
                    <div className="settings-color"><input type="color" value={scene.ambientColor} onChange={(event) => setScene({ ambientColor: event.target.value })} /><input type="number" className="plain-number" step={0.05} value={scene.ambientIntensity} onChange={(event) => setScene({ ambientIntensity: Number(event.target.value) })} /></div>
                  </label>
                </div>
              </section>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Névoa</h4>
                    <p>Adiciona profundidade e atmosfera à distância.</p>
                  </div>
                  <SettingToggle checked={scene.fogEnabled} onChange={() => setScene({ fogEnabled: !scene.fogEnabled })} label="Ativar névoa" />
                </div>
                {scene.fogEnabled ? (
                  <div className="settings-field-grid">
                    <label className="settings-field">
                      <span>Cor da névoa</span>
                      <div className="settings-color"><input type="color" value={scene.fogColor} onChange={(event) => setScene({ fogColor: event.target.value })} /><code>{scene.fogColor.toUpperCase()}</code></div>
                    </label>
                    <label className="settings-field">
                      <span>Início / fim</span>
                      <div className="settings-color"><input type="number" className="plain-number" value={scene.fogNear} onChange={(event) => setScene({ fogNear: Number(event.target.value) })} /><input type="number" className="plain-number" value={scene.fogFar} onChange={(event) => setScene({ fogFar: Number(event.target.value) })} /></div>
                    </label>
                  </div>
                ) : <p className="settings-hint">Ative a névoa para ajustar cor e distância.</p>}
              </section>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Grade do palco</h4>
                    <p>Referência visual para posicionar objetos.</p>
                  </div>
                  <SettingToggle checked={scene.gridVisible} onChange={() => setScene({ gridVisible: !scene.gridVisible })} label="Mostrar grade" />
                </div>
                <div className="settings-field-grid">
                  <label className="settings-field"><span>Tamanho da célula</span><input type="number" className="plain-number" value={scene.gridSize} onChange={(event) => setScene({ gridSize: Number(event.target.value) })} /></label>
                  <label className="settings-field"><span>Divisões</span><input type="number" className="plain-number" value={scene.gridDivisions} onChange={(event) => setScene({ gridDivisions: Number(event.target.value) })} /></label>
                </div>
              </section>
            </div>
          ) : tab === "atmosfera" ? (
            <div className="settings-tab-panel">
              <div className="settings-panel-head">
                <span className="settings-panel-head__icon"><IconSun size={18} /></span>
                <div>
                  <h3>Atmosfera</h3>
                  <p>Céu, cores, nuvens e clima da cena 3D.</p>
                </div>
              </div>
              <div className="sky-controls sky-controls--settings">
                <div className="sky-group skybox-group">
                  <h4>Skybox</h4>
                  <div className="prop-row"><span>Ativo</span><SettingToggle checked={scene.skybox.enabled} onChange={() => setScene({ skybox: { ...scene.skybox, enabled: !scene.skybox.enabled } })} label="Ativar skybox" disabled={!scene.skybox.modelAssetId} /></div>
                  <div className="prop-row"><span>Modelo</span><select className="prop-select" value={scene.skybox.modelAssetId ?? ""} onChange={(event) => { const modelAssetId = event.target.value || null; setScene({ skybox: { ...scene.skybox, modelAssetId, enabled: Boolean(modelAssetId) } }); }}>
                    <option value="">Nenhum</option>
                    {(engine.getAssets().models ?? []).map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
                  </select></div>
                  <button type="button" className="ghost-btn skybox-group__import" onClick={onImportSkybox}>{scene.skybox.modelAssetId ? "Substituir skybox…" : "Importar skybox…"}</button>
                  {scene.skybox.modelAssetId ? <>
                    <div className="prop-row"><span>Rotação</span><div className="sky-inline"><input className="sky-range" type="range" min={0} max={360} step={1} value={scene.skybox.rotation} onChange={(event) => setScene({ skybox: { ...scene.skybox, rotation: Number(event.target.value) } })} /><code>{Math.round(scene.skybox.rotation)}°</code></div></div>
                    <div className="prop-row"><span>Intensidade</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.skybox.intensity} onChange={(event) => setScene({ skybox: { ...scene.skybox, intensity: Number(event.target.value) } })} /></div>
                    <p className="skybox-group__note">O skybox substitui o céu procedural. Ele não é adicionado como objeto da cena.</p>
                  </> : <p className="skybox-group__note">Importe um modelo GLB/GLTF de skybox ou escolha um modelo já importado.</p>}
                </div>

                <div className="sky-group">
                  <h4>Céu e ciclo</h4>
                  <div className="prop-row"><span>Atmosfera</span><SettingToggle checked={scene.sky.enabled} onChange={() => setScene({ sky: { ...scene.sky, enabled: !scene.sky.enabled } })} label="Ativar atmosfera" /></div>
                  <div className="prop-row"><span>Céu anime</span><SettingToggle checked={scene.sky.animeSky} onChange={() => setScene({ sky: { ...scene.sky, animeSky: !scene.sky.animeSky } })} label="Ativar céu anime" /></div>
                  {scene.sky.animeSky ? <div className="prop-row"><span>Rotação do céu</span><div className="sky-inline"><input className="sky-range" type="range" min={0} max={360} step={1} value={scene.sky.animeRotation} onChange={(event) => setScene({ sky: { ...scene.sky, animeRotation: Number(event.target.value) } })} /><code>{Math.round(scene.sky.animeRotation)}°</code></div></div> : null}
                  <div className="prop-row"><span>Hora</span><div className="sky-inline"><input className="sky-range" type="range" min={0} max={24} step={0.05} value={scene.sky.timeOfDay} onChange={(event) => setScene({ sky: { ...scene.sky, timeOfDay: Number(event.target.value) } })} /><code>{formatSkyTime(scene.sky.timeOfDay)}</code></div></div>
                  <div className="prop-row"><span>Ciclo automático</span><SettingToggle checked={scene.sky.autoCycle} onChange={() => setScene({ sky: { ...scene.sky, autoCycle: !scene.sky.autoCycle } })} label="Ativar ciclo automático" /></div>
                  <div className="prop-row"><span>Velocidade do ciclo</span><input type="number" className="plain-number" min={0} max={8} step={0.1} value={scene.sky.cycleSpeed} onChange={(event) => setScene({ sky: { ...scene.sky, cycleSpeed: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Intensidade do sol</span><input type="number" className="plain-number" min={0} max={5} step={0.05} value={scene.sky.sunIntensity} onChange={(event) => setScene({ sky: { ...scene.sky, sunIntensity: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Intensidade da lua</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.sky.moonIntensity} onChange={(event) => setScene({ sky: { ...scene.sky, moonIntensity: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Estrelas</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.sky.starIntensity} onChange={(event) => setScene({ sky: { ...scene.sky, starIntensity: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Luz atmosférica</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.sky.ambientIntensity} onChange={(event) => setScene({ sky: { ...scene.sky, ambientIntensity: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Neblina / horizonte</span><input type="number" className="plain-number" min={0} max={1} step={0.01} value={scene.sky.haze} onChange={(event) => setScene({ sky: { ...scene.sky, haze: Number(event.target.value) } })} /></div>
                </div>

                <div className="sky-group">
                  <h4>Cores</h4>
                  {([
                    ["Zênite", "zenithColor"], ["Horizonte", "horizonColor"], ["Solo", "groundColor"],
                    ["Sol", "sunColor"], ["Lua", "moonColor"], ["Nuvens", "cloudColor"], ["Sombra das nuvens", "cloudShadowColor"],
                  ] as Array<[string, keyof SkySettings]>).map(([label, key]) => (
                    <div className="prop-row" key={key}><span>{label}</span><div className="color-field"><input type="color" value={String(scene.sky[key])} onChange={(event) => setScene({ sky: { ...scene.sky, [key]: event.target.value } })} /><code>{String(scene.sky[key]).toUpperCase()}</code></div></div>
                  ))}
                </div>

                <div className="sky-group">
                  <h4>Nuvens volumétricas</h4>
                  <div className="prop-row"><span>Cobertura</span><div className="sky-inline"><input className="sky-range" type="range" min={0} max={1} step={0.01} value={scene.sky.cloudCoverage} onChange={(event) => setScene({ sky: { ...scene.sky, cloudCoverage: Number(event.target.value) } })} /><code>{Math.round(scene.sky.cloudCoverage * 100)}%</code></div></div>
                  <div className="prop-row"><span>Densidade</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.sky.cloudDensity} onChange={(event) => setScene({ sky: { ...scene.sky, cloudDensity: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Velocidade</span><input type="number" className="plain-number" min={0} max={5} step={0.05} value={scene.sky.cloudSpeed} onChange={(event) => setScene({ sky: { ...scene.sky, cloudSpeed: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Escala</span><input type="number" className="plain-number" min={0.001} max={0.08} step={0.001} value={scene.sky.cloudScale} onChange={(event) => setScene({ sky: { ...scene.sky, cloudScale: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Altitude</span><input type="number" className="plain-number" min={20} max={400} step={1} value={scene.sky.cloudHeight} onChange={(event) => setScene({ sky: { ...scene.sky, cloudHeight: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Espessura</span><input type="number" className="plain-number" min={2} max={180} step={1} value={scene.sky.cloudThickness} onChange={(event) => setScene({ sky: { ...scene.sky, cloudThickness: Number(event.target.value) } })} /></div>
                </div>

                <div className="sky-group">
                  <h4>Clima</h4>
                  <div className="prop-row"><span>Modo</span><select className="prop-select" value={scene.weather.mode} onChange={(event) => setScene({ weather: { ...scene.weather, mode: event.target.value as WeatherMode } })}>
                    <option value="clear">Limpo</option><option value="cloudy">Nublado</option><option value="rain">Chuva</option><option value="snow">Neve</option><option value="storm">Tempestade</option>
                  </select></div>
                  <div className="prop-row"><span>Intensidade</span><div className="sky-inline"><input className="sky-range" type="range" min={0} max={1.5} step={0.01} value={scene.weather.intensity} onChange={(event) => setScene({ weather: { ...scene.weather, intensity: Number(event.target.value) } })} /><code>{Math.round(scene.weather.intensity * 100)}%</code></div></div>
                  <div className="prop-row"><span>Vento</span><input type="number" className="plain-number" min={0} max={3} step={0.05} value={scene.weather.wind} onChange={(event) => setScene({ weather: { ...scene.weather, wind: Number(event.target.value) } })} /></div>
                  <div className="prop-row"><span>Relâmpagos</span><SettingToggle checked={scene.weather.lightning} onChange={() => setScene({ weather: { ...scene.weather, lightning: !scene.weather.lightning } })} label="Ativar relâmpagos" /></div>
                  <div className="sky-presets">
                    {(["anime", "amanhecer", "meiodia", "entardecer", "noite", "tempestade"] as const).map((preset) => (
                      <button key={preset} type="button" className="ghost-btn" onClick={() => applySkyPreset(preset, scene, setScene)}>{SKY_PRESET_LABELS[preset]}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="settings-tab-panel">
              <div className="settings-panel-head">
                <span className="settings-panel-head__icon"><IconBolt size={18} /></span>
                <div>
                  <h3>Física</h3>
                  <p>Simulação, gravidade e ferramentas de depuração.</p>
                </div>
              </div>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Simulação</h4>
                    <p>Ativa colisões e define a gravidade do mundo.</p>
                  </div>
                  <SettingToggle checked={scene.physicsEnabled} onChange={() => setScene({ physicsEnabled: !scene.physicsEnabled })} label="Ativar física" />
                </div>
                <div className="settings-field-grid settings-field-grid--three">
                  {[0, 1, 2].map((axis) => (
                    <label className="settings-field" key={axis}>
                      <span>Gravidade {["X", "Y", "Z"][axis]}</span>
                      <input type="number" className="plain-number" step={0.1} value={scene.gravity[axis]} onChange={(event) => { const gravity = [...scene.gravity] as [number, number, number]; gravity[axis] = Number(event.target.value); setScene({ gravity }); }} />
                    </label>
                  ))}
                  <label className="settings-field"><span>Iterações</span><input type="number" className="plain-number" min={1} max={30} value={scene.physicsIterations} onChange={(event) => setScene({ physicsIterations: Number(event.target.value) })} /></label>
                </div>
              </section>
              <section className="settings-card">
                <div className="settings-card__head">
                  <div>
                    <h4>Depuração</h4>
                    <p>Visualize colisores e a câmera ativa.</p>
                  </div>
                </div>
                <div className="settings-toggle-list">
                  <div><span>Mostrar colisores</span><SettingToggle checked={scene.physicsDebug} onChange={() => setScene({ physicsDebug: !scene.physicsDebug })} label="Mostrar colisores" /></div>
                  <div><span>Prévia da câmera</span><SettingToggle checked={scene.cameraPreview} onChange={() => setScene({ cameraPreview: !scene.cameraPreview })} label="Prévia da câmera" /></div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      <footer className="project-settings__footer">
        <span>As alterações são aplicadas em tempo real.</span>
        <button type="button" className="btn btn--light btn--sm" onClick={onClose}>Concluir</button>
      </footer>
    </div>
  );
}
