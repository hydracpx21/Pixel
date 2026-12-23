import { useRef, useState } from "react";
import type { GameEngine } from "../../engine/pro/GameEngine";
import type { PluginView } from "../../engine/pro/types";
import { IconCheck, IconCode, IconDownload, IconPlus, IconRefresh, IconTrash } from "../icons";

const STARTER_SOURCE = `const plugin = {
  onLoad(api) {
    api.log("Plugin carregado");
    api.commands.register("Rodar seleção", (context) => {
      const node = context.scene.findNode("Cubo");
      if (node) context.scene.updateTransform(node.id, {
        rotation: [node.transform.rotation[0], node.transform.rotation[1] + 0.5, node.transform.rotation[2]]
      });
    }, "Gira o nó chamado Cubo em 0,5 radiano");
  },
  onUpdate(api) {
    // Executado a cada frame enquanto o plugin estiver ativo.
  },
  onUnload(api) {
    api.log("Plugin descarregado");
  }
};`;

interface PluginsPanelProps {
  engine: GameEngine | null;
  onRefresh: () => void;
  onNotify: (message: string) => void;
}

export function PluginsPanel({ engine, onRefresh, onNotify }: PluginsPanelProps) {
  const plugins = engine?.getPlugins() ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorId, setEditorId] = useState<string | null>(null);
  const [editorSource, setEditorSource] = useState("");
  const [name, setName] = useState("Meu Plugin");
  const [version, setVersion] = useState("1.0.0");
  const [author, setAuthor] = useState("Equipe Pixel Engine");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState(STARTER_SOURCE);
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = plugins.find((plugin) => plugin.id === selectedId) ?? null;
  const refresh = () => onRefresh();

  const install = () => {
    if (!engine) return;
    const id = engine.installPlugin({ name, version, author, description, source });
    onNotify(id ? "Plugin instalado e ativado" : "Preencha nome e código do plugin");
    if (id) setSelectedId(id);
    refresh();
  };

  const installFile = async (file: File) => {
    if (!engine) return;
    const text = await file.text();
    let input = { name: file.name.replace(/\.[^.]+$/, ""), version: "1.0.0", author: "Importado", description: "", source: text };
    if (file.name.endsWith(".json")) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        input = {
          name: String(parsed.name ?? input.name),
          version: String(parsed.version ?? "1.0.0"),
          author: String(parsed.author ?? "Importado"),
          description: String(parsed.description ?? ""),
          source: String(parsed.source ?? parsed.code ?? ""),
        };
      } catch {
        onNotify("JSON de plugin inválido");
        return;
      }
    }
    const id = engine.installPlugin(input);
    onNotify(id ? "Plugin importado e ativado" : "Arquivo de plugin inválido");
    if (id) setSelectedId(id);
    refresh();
  };

  const openEditor = (plugin: PluginView) => {
    setSelectedId(plugin.id);
    setEditorId(plugin.id);
    setEditorSource(plugin.source);
  };

  const saveEditor = () => {
    if (!engine || !editorId) return;
    const ok = engine.updatePluginSource(editorId, editorSource);
    onNotify(ok ? "Código do plugin atualizado" : "Não foi possível atualizar o plugin");
    refresh();
  };

  return (
    <div className="plugins-panel">
      <header className="plugins-panel__head">
        <div>
          <strong>Plugins</strong>
          <span>Instalação, ciclo de vida e API JavaScript própria.</span>
        </div>
        <div className="plugins-panel__actions">
          <button type="button" className="animation-action" onClick={() => fileRef.current?.click()}><IconDownload size={12} /> Instalar arquivo</button>
          <input ref={fileRef} type="file" accept=".json,.js" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void installFile(file); event.target.value = ""; }} />
        </div>
      </header>

      <div className="plugins-panel__body">
        <section className="plugins-panel__list">
          <div className="plugins-panel__section-title"><span>Instalados</span><code>{plugins.length}</code></div>
          {plugins.length === 0 ? <p className="panel-empty">Nenhum plugin instalado. Use o formulário ao lado ou importe um arquivo.</p> : plugins.map((plugin) => (
            <article key={plugin.id} className={`plugin-card${plugin.active ? " is-active" : ""}${plugin.error ? " has-error" : ""}`} onClick={() => setSelectedId(plugin.id)}>
              <header className="plugin-card__head">
                <div>
                  <strong>{plugin.name}</strong>
                  <span>v{plugin.version} · {plugin.author} · API {plugin.apiVersion}</span>
                </div>
                <span className={`plugin-status${plugin.active ? " is-active" : ""}`}>{plugin.active ? "Ativo" : plugin.error ? "Erro" : "Inativo"}</span>
              </header>
              {plugin.description ? <p className="plugin-card__description">{plugin.description}</p> : null}
              {plugin.error ? <p className="plugin-card__error">{plugin.error}</p> : null}
              <div className="plugin-card__actions">
                <button type="button" className="animation-action" onClick={(event) => { event.stopPropagation(); engine?.setPluginEnabled(plugin.id, !plugin.active); onNotify(plugin.active ? "Plugin desativado" : "Plugin ativado"); refresh(); }}>{plugin.active ? "Desativar" : "Ativar"}</button>
                <button type="button" className="animation-action" onClick={(event) => { event.stopPropagation(); openEditor(plugin); }}><IconCode size={12} /> Editar código</button>
                <button type="button" className="animation-action is-danger" onClick={(event) => { event.stopPropagation(); if (window.confirm(`Remover o plugin ${plugin.name}?`)) { engine?.removePlugin(plugin.id); onNotify("Plugin removido"); if (selectedId === plugin.id) setSelectedId(null); refresh(); } }}><IconTrash size={12} /> Remover</button>
              </div>
              {plugin.commands.length > 0 ? (
                <div className="plugin-card__commands">
                  <span>Comandos:</span>
                  {plugin.commands.map((command) => <button key={command.id} type="button" className="ghost-btn" title={command.description} onClick={(event) => { event.stopPropagation(); engine?.runPluginCommand(plugin.id, command.id); onNotify(`Comando executado: ${command.label}`); refresh(); }}>{command.label}</button>)}
                </div>
              ) : null}
            </article>
          ))}

          {selected ? (
            <div className="plugin-details">
              <div className="plugins-panel__section-title"><span>API do plugin</span><code>v1</code></div>
              <p className="plugin-details__hint">O código recebe <code>api</code> e pode expor <code>onLoad</code>, <code>onUpdate</code>, <code>onUnload</code>, comandos e eventos.</p>
              <pre className="plugin-details__code">{`api.scene.active/list/create/setActive/load/unload/transition/main
api.scene.findNode/nodes/addPrimitive/addLight/addCamera/removeNode
api.scene.selectNode/setMaterial/updateTransform
api.material.list/create/update/apply
api.commands.register(label, handler, description)
api.on(event, handler) // sceneChanged, selectionChanged, pluginsChanged
api.log(message, level), api.notify(message), api.time, api.delta`}</pre>
            </div>
          ) : null}
        </section>

        <aside className="plugins-panel__form">
          <div className="plugins-panel__section-title"><span>Instalar novo plugin</span><IconPlus size={13} /></div>
          <p className="plugin-details__hint">Plugins executam JavaScript no projeto. Instale apenas código confiável.</p>
          <label>Nome<input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <div className="plugins-panel__row">
            <label>Versão<input value={version} onChange={(event) => setVersion(event.target.value)} /></label>
            <label>Autor<input value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
          </div>
          <label>Descrição<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <label>Código<textarea value={source} onChange={(event) => setSource(event.target.value)} rows={13} spellCheck={false} /></label>
          <button type="button" className="animation-action" onClick={install}><IconPlus size={12} /> Instalar e ativar</button>

          {editorId ? (
            <div className="plugin-editor">
              <div className="plugins-panel__section-title"><span>Editar código</span><IconRefresh size={13} /></div>
              <textarea value={editorSource} onChange={(event) => setEditorSource(event.target.value)} rows={13} spellCheck={false} />
              <button type="button" className="animation-action" onClick={saveEditor}><IconCheck size={12} /> Salvar e recarregar</button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
