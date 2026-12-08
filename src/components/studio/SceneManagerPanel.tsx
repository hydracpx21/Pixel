import { useMemo, useRef, useState } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { SceneConnectionKind, SceneData, SceneManagerIssue } from "../../engine/pro/types";
import { IconCheck, IconDownload, IconFilm, IconPlus, IconRefresh, IconTrash } from "../icons";

interface SceneManagerPanelProps {
  engine: GameEngine | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
}

const CONNECTION_KINDS: Array<{ value: SceneConnectionKind; label: string }> = [
  { value: "load", label: "Carregar" },
  { value: "unload", label: "Descarregar" },
  { value: "transition", label: "Transição" },
  { value: "dependency", label: "Dependência" },
];

export function SceneManagerPanel({ engine, onRefresh, onNotify }: SceneManagerPanelProps) {
  const data = engine?.getProjectData();
  const scenes = data?.scenes ?? [];
  const loaded = engine?.getLoadedSceneInstances() ?? [];
  const mainSceneId = engine?.getMainSceneId() ?? "";
  const activeSceneId = engine?.getActiveSceneId() ?? "";
  const [expanded, setExpanded] = useState<string | null>(null);
  const [issues, setIssues] = useState<SceneManagerIssue[] | null>(null);
  const [dependencyTargets, setDependencyTargets] = useState<Record<string, string>>({});
  const [connectionTargets, setConnectionTargets] = useState<Record<string, string>>({});
  const [connectionKinds, setConnectionKinds] = useState<Record<string, SceneConnectionKind>>({});
  const importRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(() => [...scenes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [scenes]);
  const sceneName = (id: string) => scenes.find((scene) => scene.id === id)?.name ?? id;
  const refresh = () => onRefresh();

  const run = (message: string, action: () => void) => {
    action();
    onNotify(message);
    refresh();
  };

  const createScene = (workspace: "3d" | "2d") => run(`Cena ${workspace.toUpperCase()} criada`, () => engine?.createScene(workspace));

  const reorder = (id: string, direction: -1 | 1) => {
    const ids = sorted.map((scene) => scene.id);
    const index = ids.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    run("Ordem das cenas atualizada", () => engine?.reorderScenes(ids));
  };

  const importScene = async (file: File) => {
    if (!engine) return;
    const id = await engine.importScene(file);
    onNotify(id ? "Cena importada" : "Não foi possível importar a cena");
    refresh();
  };

  const update = (scene: SceneData, patch: Parameters<GameEngine["updateSceneManager"]>[1]) => run("Cena atualizada", () => engine?.updateSceneManager(scene.id, patch));

  return (
    <div className="scene-manager">
      <header className="scene-manager__head">
        <div>
          <strong>Gerenciador de Cenas</strong>
          <span>Criação, instanciação, dependências, conexões e carregamento aditivo.</span>
        </div>
        <div className="scene-manager__actions">
          <button type="button" className="animation-action" onClick={() => createScene("3d")}><IconPlus size={12} /> Cena 3D</button>
          <button type="button" className="animation-action" onClick={() => createScene("2d")}><IconPlus size={12} /> Cena 2D</button>
          <button type="button" className="animation-action" onClick={() => run("Executando a partir da cena principal", () => engine?.playFromMainScene())}>Jogar principal</button>
          <button type="button" className="animation-action" onClick={() => importRef.current?.click()}><IconDownload size={12} /> Importar</button>
          <button type="button" className="animation-action" onClick={() => setIssues(engine?.validateScenes() ?? [])}><IconCheck size={12} /> Validar</button>
          <input ref={importRef} type="file" accept=".json,.scene.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importScene(file); event.target.value = ""; }} />
        </div>
      </header>

      {issues ? (
        <div className={`scene-issues${issues.length ? " has-issues" : ""}`}>
          <div className="scene-issues__head"><strong>Validação</strong><button type="button" className="ghost-btn" onClick={() => setIssues(null)}>Fechar</button></div>
          {issues.length === 0 ? <p><IconCheck size={13} /> Nenhum problema encontrado.</p> : issues.map((issue, index) => (
            <p key={`${issue.sceneId}-${index}`} className={`scene-issue scene-issue--${issue.level}`}><span>{issue.level === "error" ? "Erro" : "Aviso"}</span>{sceneName(issue.sceneId)}: {issue.message}</p>
          ))}
        </div>
      ) : null}

      <div className="scene-manager__body">
        <section className="scene-manager__list">
          <div className="scene-manager__section-title"><span>Cenas do projeto</span><code>{scenes.length}</code></div>
          {sorted.map((scene) => {
            const isActive = scene.id === activeSceneId;
            const isMain = scene.id === mainSceneId;
            const sceneInstances = loaded.filter((instance) => instance.sceneId === scene.id);
            const dependencies = scene.dependencies ?? [];
            const connections = scene.connections ?? [];
            const otherScenes = scenes.filter((item) => item.id !== scene.id);
            return (
              <article key={scene.id} className={`scene-card${isActive ? " is-active" : ""}`}>
                <header className="scene-card__head">
                  <div className="scene-card__title">
                    <span className={`scene-card__icon scene-card__icon--${scene.workspace}`}><IconFilm size={15} /></span>
                    <div>
                      <strong>{scene.name}</strong>
                      <span>{scene.workspace.toUpperCase()} · {scene.nodes.length} nós · ordem {scene.order ?? 0}</span>
                    </div>
                  </div>
                  <div className="scene-card__badges">
                    {isActive ? <span className="scene-badge scene-badge--active">Ativa</span> : null}
                    {isMain ? <span className="scene-badge scene-badge--main">Principal</span> : null}
                    {scene.loadOnStart ? <span className="scene-badge">Início</span> : null}
                  </div>
                </header>
                <div className="scene-card__meta">
                  <span>{scene.description || "Sem descrição"}</span>
                  <span>{dependencies.length} dependência(s) · {connections.length} conexão(ões) · {sceneInstances.length} instância(s) carregada(s)</span>
                </div>
                <div className="scene-card__actions">
                  <button type="button" className="animation-action" onClick={() => run(`Cena ativa: ${scene.name}`, () => engine?.setScene(scene.id))}>Ativar</button>
                  <button type="button" className="animation-action" onClick={() => run("Cena principal definida", () => engine?.setMainScene(scene.id))}>Principal</button>
                  <button type="button" className="animation-action" onClick={() => run("Cena instanciada na cena ativa", () => engine?.instantiateScene(scene.id))}>Instanciar</button>
                  <button type="button" className="animation-action" onClick={() => run(`Cena carregada no modo ${scene.loadMode === "additive" ? "aditivo" : "único"}`, () => engine?.loadSceneMode(scene.id))}>Carregar</button>
                  <button type="button" className="animation-action" onClick={() => run("Cena carregada em modo aditivo", () => engine?.loadSceneAdditive(scene.id))}>Aditivo</button>
                  <button type="button" className="animation-action" onClick={() => run("Instâncias descarregadas", () => engine?.unloadScenesOf(scene.id))} disabled={sceneInstances.length === 0}>Descarregar</button>
                  <button type="button" className="animation-action" onClick={() => run("Transição executada", () => { void engine?.transitionToScene(scene.id); })}>Transição</button>
                  <button type="button" className="animation-action" onClick={() => run("Cena duplicada", () => engine?.duplicateScene(scene.id))}>Duplicar</button>
                  <button type="button" className="animation-action" onClick={() => engine?.exportScene(scene.id)}><IconDownload size={12} /> Exportar</button>
                  <button type="button" className="animation-action" onClick={() => reorder(scene.id, -1)} disabled={sorted[0]?.id === scene.id} title="Mover para cima">↑</button>
                  <button type="button" className="animation-action" onClick={() => reorder(scene.id, 1)} disabled={sorted[sorted.length - 1]?.id === scene.id} title="Mover para baixo">↓</button>
                  <button type="button" className="animation-action" onClick={() => setExpanded((current) => current === scene.id ? null : scene.id)}>{expanded === scene.id ? "Fechar edição" : "Editar"}</button>
                  <button type="button" className="animation-action is-danger" onClick={() => { if (window.confirm(`Excluir a cena ${scene.name}?`)) run("Cena excluída", () => engine?.deleteScene(scene.id)); }} disabled={scenes.length <= 1}><IconTrash size={12} /></button>
                </div>

                {expanded === scene.id ? (
                  <div className="scene-card__editor">
                    <div className="scene-editor-grid">
                      <label>Descrição<textarea value={scene.description ?? ""} rows={2} onChange={(event) => update(scene, { description: event.target.value })} /></label>
                      <label>Etiquetas<input value={(scene.tags ?? []).join(", ")} onChange={(event) => update(scene, { tags: event.target.value.split(",") })} placeholder="gameplay, menu, tutorial" /></label>
                      <label>Modo de carregamento<select value={scene.loadMode ?? "single"} onChange={(event) => update(scene, { loadMode: event.target.value as SceneData["loadMode"] })}><option value="single">Única</option><option value="additive">Aditiva</option></select></label>
                      <label>Ordem<input type="number" value={scene.order ?? 0} onChange={(event) => update(scene, { order: Number(event.target.value) })} /></label>
                      <label className="scene-editor-check"><input type="checkbox" checked={scene.loadOnStart ?? false} onChange={(event) => update(scene, { loadOnStart: event.target.checked })} /> Carregar ao iniciar</label>
                      <label>Transição<select value={scene.transition?.type ?? "fade"} onChange={(event) => update(scene, { transition: { ...(scene.transition ?? { type: "fade", duration: 0.35, color: "#05070c" }), type: event.target.value as NonNullable<SceneData["transition"]>["type"] } })}><option value="none">Nenhuma</option><option value="fade">Esmaecer</option><option value="black">Preto</option></select></label>
                      <label>Duração (s)<input type="number" min={0} max={10} step={0.05} value={scene.transition?.duration ?? 0.35} onChange={(event) => update(scene, { transition: { ...(scene.transition ?? { type: "fade", duration: 0.35, color: "#05070c" }), duration: Math.max(0, Number(event.target.value)) } })} /></label>
                      <label>Cor<input type="color" value={scene.transition?.color ?? "#05070c"} onChange={(event) => update(scene, { transition: { ...(scene.transition ?? { type: "fade", duration: 0.35, color: "#05070c" }), color: event.target.value } })} /></label>
                    </div>

                    <div className="scene-editor-block">
                      <div className="scene-editor-block__head"><strong>Dependências</strong><span>Carregadas antes desta cena.</span></div>
                      <div className="scene-chip-list">
                        {dependencies.length === 0 ? <span className="scene-empty">Nenhuma dependência.</span> : dependencies.map((dependencyId) => (
                          <span key={dependencyId} className="scene-chip">{sceneName(dependencyId)}<button type="button" onClick={() => run("Dependência removida", () => engine?.removeSceneDependency(scene.id, dependencyId))} aria-label="Remover dependência">×</button></span>
                        ))}
                      </div>
                      <div className="scene-editor-inline">
                        <select value={dependencyTargets[scene.id] ?? ""} onChange={(event) => setDependencyTargets((current) => ({ ...current, [scene.id]: event.target.value }))}>
                          <option value="">Adicionar dependência...</option>
                          {otherScenes.filter((item) => !dependencies.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                        <button type="button" className="animation-action" disabled={!dependencyTargets[scene.id]} onClick={() => { const target = dependencyTargets[scene.id]; if (!target) return; const added = engine?.addSceneDependency(scene.id, target); onNotify(added ? "Dependência adicionada" : "Dependência recusada"); setDependencyTargets((current) => ({ ...current, [scene.id]: "" })); refresh(); }}>Adicionar</button>
                      </div>
                    </div>

                    <div className="scene-editor-block">
                      <div className="scene-editor-block__head"><strong>Conexões</strong><span>Fluxos de carregamento, descarregamento e transição.</span></div>
                      <div className="scene-connection-list">
                        {connections.length === 0 ? <span className="scene-empty">Nenhuma conexão.</span> : connections.map((connection) => (
                          <div key={connection.id} className="scene-connection">
                            <span className={`scene-connection__kind scene-connection__kind--${connection.kind}`}>{CONNECTION_KINDS.find((kind) => kind.value === connection.kind)?.label ?? connection.kind}</span>
                            <span>{connection.label ? `${connection.label} → ${sceneName(connection.toSceneId)}` : sceneName(connection.toSceneId)}</span>
                            <button type="button" onClick={() => run("Conexão removida", () => engine?.removeSceneConnection(scene.id, connection.id))} aria-label="Remover conexão"><IconTrash size={12} /></button>
                          </div>
                        ))}
                      </div>
                      <div className="scene-editor-inline">
                        <select value={connectionTargets[scene.id] ?? ""} onChange={(event) => setConnectionTargets((current) => ({ ...current, [scene.id]: event.target.value }))}>
                          <option value="">Conectar a...</option>
                          {otherScenes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                        <select value={connectionKinds[scene.id] ?? "load"} onChange={(event) => setConnectionKinds((current) => ({ ...current, [scene.id]: event.target.value as SceneConnectionKind }))}>
                          {CONNECTION_KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
                        </select>
                        <button type="button" className="animation-action" disabled={!connectionTargets[scene.id]} onClick={() => { const target = connectionTargets[scene.id]; if (!target) return; engine?.addSceneConnection(scene.id, target, connectionKinds[scene.id] ?? "load"); onNotify("Conexão adicionada"); setConnectionTargets((current) => ({ ...current, [scene.id]: "" })); refresh(); }}>Conectar</button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </section>

        <aside className="scene-manager__side">
          <div className="scene-manager__section-title"><span>Instâncias carregadas</span><code>{loaded.length}</code></div>
          {loaded.length === 0 ? <p className="panel-empty">Nenhuma cena carregada em modo aditivo.</p> : loaded.map((instance) => (
            <div key={instance.id} className="scene-instance">
              <div><strong>{instance.name}</strong><span>{instance.workspace.toUpperCase()} · {instance.id.slice(0, 8)}</span></div>
              <div className="scene-instance__actions">
                <button type="button" className="ghost-btn" onClick={() => run("Cena ativa alterada", () => engine?.setScene(instance.sceneId))}>Abrir</button>
                <button type="button" className="ghost-btn" onClick={() => run("Instância descarregada", () => engine?.unloadSceneInstance(instance.id))}>Descarregar</button>
              </div>
            </div>
          ))}
          <div className="scene-manager__section-title"><span>Atalhos</span></div>
          <p className="scene-manager__hint"><IconRefresh size={12} /> Alterações são salvas automaticamente no projeto.</p>
          <p className="scene-manager__hint">A cena principal é usada como ponto de entrada do projeto.</p>
        </aside>
      </div>
    </div>
  );
}
