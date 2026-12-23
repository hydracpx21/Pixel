import { useMemo, useRef, useState } from "react";
import type { Project, ProjectKind } from "../data/projects";
import { downloadProject, loadProjectData } from "../engine/pro/persist";
import {
  IconArrowRight,
  IconBolt,
  IconChart,
  IconClose,
  IconCube,
  IconDownload,
  IconDots,
  IconFilm,
  IconFolder,
  IconGrid,
  IconInfo,
  IconLayers,
  IconLogout,
  IconMove,
  IconPlus,
  IconSearch,
  IconSun,
  IconTerminal,
  IconTrash,
  IconUsers,
} from "../components/icons";
import { PROJECT_TEMPLATES, type ProjectTemplate, type TemplateId } from "./templates";
import { getCollabProfile } from "../engine/collab";
import { UpdatePublisher } from "./UpdatePublisher";

type View = "projects" | "templates" | "about";

interface ProjectManagerProps {
  projects: Project[];
  onCreate: (options: { name: string; kind: ProjectKind; template: TemplateId }) => Promise<void>;
  onOpen: (project: Project) => void;
  onDuplicate: (project: Project) => void;
  onDelete: (project: Project) => void;
  onImport: (file: File) => Promise<void>;
  onExit: () => void;
  onJoin: (code: string, name: string) => Promise<void>;
  initialJoinCode?: string;
}

const COVER_CLASS: Record<string, string> = {
  cityDay: "is-day",
  cityNight: "is-night",
  torii: "is-torii",
  classroom: "is-classroom",
};

const templateName = (id: string) =>
  PROJECT_TEMPLATES.find((template) => template.id === id)?.name ?? "Mundo 3D";

function TemplateGlyph({ template, size = 22 }: { template: ProjectTemplate; size?: number }) {
  if (template.workspace === "2d") return <IconGrid size={size} />;
  if (template.id === "terrain") return <IconLayers size={size} />;
  if (template.id === "physics") return <IconBolt size={size} />;
  if (template.id === "game3d") return <IconMove size={size} />;
  return <IconCube size={size} />;
}

export function ProjectManager({ projects, onCreate, onOpen, onDuplicate, onDelete, onImport, onExit, onJoin, initialJoinCode }: ProjectManagerProps) {
  const [view, setView] = useState<View>("projects");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(Boolean(initialJoinCode));
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    if (!term) return projects;
    return projects.filter(
      (project) =>
        project.name.toLocaleLowerCase("pt-BR").includes(term) ||
        templateName(project.template).toLocaleLowerCase("pt-BR").includes(term),
    );
  }, [projects, query]);

  const counts = useMemo(() => {
    const three = projects.filter((project) => project.kind === "3D").length;
    return { three, two: projects.length - three };
  }, [projects]);

  const exportProject = async (project: Project) => {
    const data = await loadProjectData(project.id);
    if (data) downloadProject(data);
  };

  const handleImport = async (file: File) => {
    setBusy(true);
    try {
      await onImport(file);
      setView("projects");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="re-app">
      <aside className="re-rail">
        <div className="re-rail__brand" aria-label="Pixel Engine">
          <span>PE</span>
        </div>
        <nav className="re-rail__nav" aria-label="Navegação principal">
          <button type="button" className={view === "projects" ? "is-active" : ""} onClick={() => setView("projects")} title="Projetos" aria-label="Projetos">
            <IconFolder size={20} />
          </button>
          <button type="button" className={view === "templates" ? "is-active" : ""} onClick={() => setView("templates")} title="Modelos" aria-label="Modelos">
            <IconLayers size={20} />
          </button>
          <button type="button" className={view === "about" ? "is-active" : ""} onClick={() => setView("about")} title="Sobre a engine" aria-label="Sobre a engine">
            <IconInfo size={20} />
          </button>
        </nav>
        <div className="re-rail__foot">
          <button type="button" onClick={onExit} title="Sair" aria-label="Sair">
            <IconLogout size={19} />
          </button>
        </div>
      </aside>

      <main className="re-main">
        <header className="re-topbar">
          <div className="re-topbar__title">
            <span className="re-eyebrow">Pixel Engine · Studio</span>
            <h1>{view === "projects" ? "Projetos" : view === "templates" ? "Modelos" : "Engine"}</h1>
          </div>
          <div className="re-topbar__actions">
            {view === "projects" ? (
              <label className="re-search">
                <IconSearch size={15} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar projetos" aria-label="Buscar projetos" />
                {query ? <button type="button" onClick={() => setQuery("")} aria-label="Limpar busca"><IconClose size={12} /></button> : null}
              </label>
            ) : null}
            <button type="button" className="re-btn re-btn--ghost" onClick={() => setJoinOpen(true)}>
              <IconUsers size={15} /> Entrar em sessão
            </button>
            <button type="button" className="re-btn re-btn--ghost" onClick={() => importRef.current?.click()} disabled={busy}>
              <IconDownload size={15} /> Importar
            </button>
            <button type="button" className="re-btn re-btn--primary" onClick={() => setCreateOpen(true)}>
              <IconPlus size={15} /> Novo projeto
            </button>
          </div>
        </header>

        <div className="re-scroll">
          {view === "projects" ? (
            <>
              <section className="re-hero">
                <div className="re-hero__copy">
                  <span className="re-pill"><i /> Engine pronta</span>
                  <h2>Construa mundos 2D e 3D com ferramentas reais.</h2>
                  <p>Renderização PBR e toon, física, iluminação, terreno esculpível, materiais, shaders, animação e scripting em um único estúdio.</p>
                  <div className="re-hero__stats">
                    <div><strong>{projects.length}</strong><span>projetos</span></div>
                    <div><strong>{counts.three}</strong><span>3D</span></div>
                    <div><strong>{counts.two}</strong><span>2D</span></div>
                  </div>
                </div>
                <div className="re-hero__grid" aria-hidden="true">
                  <div className="re-hero__tile"><IconSun size={22} /><span>Iluminação</span></div>
                  <div className="re-hero__tile"><IconBolt size={22} /><span>Física</span></div>
                  <div className="re-hero__tile"><IconLayers size={22} /><span>Terreno</span></div>
                  <div className="re-hero__tile"><IconFilm size={22} /><span>Animação</span></div>
                  <div className="re-hero__tile"><IconTerminal size={22} /><span>Scripts</span></div>
                  <div className="re-hero__tile"><IconGrid size={22} /><span>UI 2D</span></div>
                </div>
              </section>

              <section className="re-section">
                <header className="re-section__head">
                  <div>
                    <h2>Começar com um modelo</h2>
                    <p>Cada modelo cria uma cena real, não uma prévia.</p>
                  </div>
                  <button type="button" className="re-link" onClick={() => setView("templates")}>Ver todos <IconArrowRight size={14} /></button>
                </header>
                <div className="re-template-row">
                  {PROJECT_TEMPLATES.slice(0, 6).map((template) => (
                    <button key={template.id} type="button" className="re-template" onClick={() => void onCreate({ name: template.name, kind: template.workspace === "2d" ? "2D" : "3D", template: template.id })}>
                      <span className={`re-template__glyph is-${template.workspace}`}><TemplateGlyph template={template} /></span>
                      <strong>{template.name}</strong>
                      <span>{template.tagline}</span>
                      <i className="re-template__go"><IconPlus size={13} /></i>
                    </button>
                  ))}
                </div>
              </section>

              <section className="re-section">
                <header className="re-section__head">
                  <div>
                    <h2>Seus projetos</h2>
                    <p>{filtered.length} de {projects.length} projetos</p>
                  </div>
                </header>
                {filtered.length === 0 ? (
                  <div className="re-empty">
                    <span className="re-empty__glyph"><IconCube size={30} /></span>
                    <h3>{projects.length === 0 ? "Nenhum projeto ainda" : "Nada encontrado"}</h3>
                    <p>{projects.length === 0 ? "Crie um projeto a partir de um modelo para abrir o estúdio." : "Ajuste a busca ou crie um novo projeto."}</p>
                    <button type="button" className="re-btn re-btn--primary" onClick={() => setCreateOpen(true)}><IconPlus size={15} /> Criar projeto</button>
                  </div>
                ) : (
                  <div className="re-project-grid">
                    {filtered.map((project) => (
                      <article key={project.id} className="re-project" onDoubleClick={() => onOpen(project)}>
                        <button type="button" className={`re-project__cover ${project.thumbnail ? "has-thumb" : COVER_CLASS[project.cover] ?? "is-day"}`} onClick={() => onOpen(project)} aria-label={`Abrir ${project.name}`}>
                          {project.thumbnail ? <img src={project.thumbnail} alt="" /> : <span className="re-project__cover-mark">{project.kind}</span>}
                          <span className="re-project__kind">{project.kind}</span>
                        </button>
                        <div className="re-project__body">
                          <div className="re-project__name">
                            <strong>{project.name}</strong>
                            <div className="re-project__menu-wrap">
                              <button type="button" className="re-icon-btn" onClick={() => setMenuFor((current) => (current === project.id ? null : project.id))} aria-label={`Ações de ${project.name}`}>
                                <IconDots size={16} />
                              </button>
                              {menuFor === project.id ? (
                                <div className="re-menu" onMouseLeave={() => setMenuFor(null)}>
                                  <button type="button" onClick={() => { setMenuFor(null); onOpen(project); }}><IconArrowRight size={14} /> Abrir projeto</button>
                                  <button type="button" onClick={() => { setMenuFor(null); onDuplicate(project); }}><IconLayers size={14} /> Duplicar</button>
                                  <button type="button" onClick={() => { setMenuFor(null); void exportProject(project); }}><IconDownload size={14} /> Exportar JSON</button>
                                  <div className="re-menu__sep" />
                                  <button type="button" className="is-danger" onClick={() => { setMenuFor(null); setPendingDelete(project); }}><IconTrash size={14} /> Excluir</button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <span className="re-project__meta">{templateName(project.template)} · {project.updatedLabel}</span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}

          {view === "templates" ? (
            <section className="re-section re-section--flush">
              <header className="re-section__head">
                <div>
                  <h2>Modelos de projeto</h2>
                  <p>Escolha uma base e comece com cenas, câmeras e sistemas configurados.</p>
                </div>
              </header>
              <div className="re-template-grid">
                {PROJECT_TEMPLATES.map((template) => (
                  <article key={template.id} className="re-template-card">
                    <span className={`re-template__glyph is-${template.workspace}`}><TemplateGlyph template={template} size={26} /></span>
                    <div className="re-template-card__head">
                      <span className="re-eyebrow">{template.tagline}</span>
                      <h3>{template.name}</h3>
                      <p>{template.description}</p>
                    </div>
                    <ul>
                      {template.features.map((feature) => <li key={feature}>{feature}</li>)}
                    </ul>
                    <button type="button" className="re-btn re-btn--primary" onClick={() => void onCreate({ name: template.name, kind: template.workspace === "2d" ? "2D" : "3D", template: template.id })}>
                      <IconPlus size={14} /> Criar com este modelo
                    </button>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {view === "about" ? (
            <section className="re-about">
              <div className="re-about__intro">
                <span className="re-eyebrow">Pixel Engine 2</span>
                <h2>Um estúdio de jogos com sistemas reais.</h2>
                <p>A segunda geração reorganiza o estúdio em torno de cenas, componentes e ferramentas de produção. Tudo o que aparece na interface opera sobre a cena ativa.</p>
              </div>
              <div className="re-about__grid">
                {[
                  { icon: <IconCube size={20} />, title: "Renderização", text: "WebGL 2 com PBR, toon, unlit, shaders GLSL, sombras, céu procedural e skybox." },
                  { icon: <IconBolt size={20} />, title: "Física", text: "Corpos rígidos cannon-es e planck para cenas 3D e 2D, com depuração de colisores." },
                  { icon: <IconLayers size={20} />, title: "Terreno", text: "Geração procedural e pincel de escultura com alturas persistidas por vértice." },
                  { icon: <IconFilm size={20} />, title: "Animação", text: "Clipes por keyframes, curvas, poses e animações de modelos glTF com mixer." },
                  { icon: <IconTerminal size={20} />, title: "Programação", text: "Scripts por nó com ciclo start/update, entrada, cena, atmosfera e animação." },
                  { icon: <IconGrid size={20} />, title: "Interface 2D", text: "Widgets reais de HUD com layout em 1920×1080 e eventos em execução." },
                  { icon: <IconChart size={20} />, title: "Diagnóstico", text: "Console, estatísticas de quadro, inspeção de corpos e gerenciamento de cenas." },
                  { icon: <IconFolder size={20} />, title: "Assets", text: "Importação de modelos, texturas e áudio, com pastas e biblioteca por tipo." },
                ].map((item) => (
                  <div key={item.title} className="re-about__card">
                    <span>{item.icon}</span>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                ))}
              </div>
              <div className="re-about__meta">
                <span>WebGL 2</span><span>Three.js r187</span><span>React 19</span><span>cannon-es · planck</span>
              </div>
              <UpdatePublisher />
            </section>
          ) : null}
        </div>
      </main>

      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImport(file);
          event.target.value = "";
        }}
      />

      {createOpen ? (
        <CreateProjectDialog
          busy={busy}
          onClose={() => setCreateOpen(false)}
          onCreate={async (name, template) => {
            setBusy(true);
            try {
              await onCreate({ name, kind: template.workspace === "2d" ? "2D" : "3D", template: template.id });
              setCreateOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}

      {joinOpen ? (
        <JoinSessionDialog
          initialCode={initialJoinCode}
          onClose={() => setJoinOpen(false)}
          onJoin={async (code, name) => {
            await onJoin(code, name);
            setJoinOpen(false);
          }}
        />
      ) : null}

      {pendingDelete ? (
        <div className="re-modal-scrim" onClick={() => setPendingDelete(null)}>
          <div className="re-confirm" onClick={(event) => event.stopPropagation()}>
            <h3>Excluir projeto</h3>
            <p>“{pendingDelete.name}” e todos os dados salvos serão removidos. Esta ação não pode ser desfeita.</p>
            <div className="re-confirm__actions">
              <button type="button" className="re-btn re-btn--ghost" onClick={() => setPendingDelete(null)}>Cancelar</button>
              <button type="button" className="re-btn re-btn--danger" onClick={() => { onDelete(pendingDelete); setPendingDelete(null); }}>Excluir projeto</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function JoinSessionDialog({
  initialCode,
  onClose,
  onJoin,
}: {
  initialCode?: string;
  onClose: () => void;
  onJoin: (code: string, name: string) => Promise<void>;
}) {
  const [code, setCode] = useState(initialCode ?? "");
  const [name, setName] = useState(() => getCollabProfile().name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!code.trim()) {
      setError("Informe o código de convite.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onJoin(code.trim().toUpperCase(), name.trim());
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="re-modal-scrim" onClick={onClose}>
      <div className="re-create re-create--join" onClick={(event) => event.stopPropagation()}>
        <header className="re-create__head">
          <div>
            <span className="re-eyebrow">Colaboração</span>
            <h2>Entrar em uma sessão</h2>
          </div>
          <button type="button" className="re-icon-btn" onClick={onClose} aria-label="Fechar"><IconClose size={18} /></button>
        </header>
        <div className="re-create__body">
          <div className="re-create__side">
            <label className="re-field">
              <span>Código do convite</span>
              <input
                autoFocus
                value={code}
                maxLength={8}
                className="re-join__code"
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                onKeyDown={(event) => { if (event.key === "Enter") void submit(); }}
                placeholder="A1B2C3"
              />
            </label>
            <label className="re-field">
              <span>Seu nome</span>
              <input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} placeholder="Seu nome" />
            </label>
            {error ? <p className="re-join__error" role="alert">{error}</p> : null}
            <p className="re-create__hint">
              A sessão abre o projeto compartilhado com até 5 participantes. O host controla permissões de cada pessoa.
            </p>
          </div>
        </div>
        <footer className="re-create__foot">
          <button type="button" className="re-btn re-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="button" className="re-btn re-btn--primary" disabled={busy} onClick={() => void submit()}>
            {busy ? "Entrando…" : "Entrar e abrir"} <IconArrowRight size={15} />
          </button>
        </footer>
      </div>
    </div>
  );
}

function CreateProjectDialog({
  busy,
  onClose,
  onCreate,
}: {
  busy: boolean;
  onClose: () => void;
  onCreate: (name: string, template: ProjectTemplate) => void;
}) {
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState<TemplateId>("empty3d");
  const template = PROJECT_TEMPLATES.find((item) => item.id === templateId) ?? PROJECT_TEMPLATES[0];
  const finalName = name.trim() || template.name;

  return (
    <div className="re-modal-scrim" onClick={onClose}>
      <div className="re-create" onClick={(event) => event.stopPropagation()}>
        <header className="re-create__head">
          <div>
            <span className="re-eyebrow">Novo projeto</span>
            <h2>Escolha uma base</h2>
          </div>
          <button type="button" className="re-icon-btn" onClick={onClose} aria-label="Fechar"><IconClose size={18} /></button>
        </header>
        <div className="re-create__body">
          <div className="re-create__templates">
            {PROJECT_TEMPLATES.map((item) => (
              <button key={item.id} type="button" className={`re-create__option${item.id === templateId ? " is-active" : ""}`} onClick={() => setTemplateId(item.id)}>
                <span className={`re-template__glyph is-${item.workspace}`}><TemplateGlyph template={item} size={18} /></span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.tagline} · {item.workspace.toUpperCase()}</small>
                </span>
                <i className="re-radio" />
              </button>
            ))}
          </div>
          <div className="re-create__side">
            <label className="re-field">
              <span>Nome do projeto</span>
              <input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder={template.name} onKeyDown={(event) => { if (event.key === "Enter") onCreate(finalName, template); }} />
            </label>
            <div className="re-create__summary">
              <span className="re-eyebrow">O projeto incluirá</span>
              <ul>{template.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            </div>
            <p className="re-create__hint">O projeto é salvo no navegador (IndexedDB) e aberto no estúdio imediatamente.</p>
          </div>
        </div>
        <footer className="re-create__foot">
          <button type="button" className="re-btn re-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="button" className="re-btn re-btn--primary" disabled={busy} onClick={() => onCreate(finalName, template)}>
            {busy ? "Criando…" : "Criar e abrir"} <IconArrowRight size={15} />
          </button>
        </footer>
      </div>
    </div>
  );
}
