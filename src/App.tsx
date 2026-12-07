import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { HeroBanner } from "./components/HeroBanner";
import { QuickActions } from "./components/QuickActions";
import { RecentProjects } from "./components/RecentProjects";
import { BottomPanels } from "./components/BottomPanels";
import { Sidebar, type ViewId } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { ConfirmModal, OpenProjectModal } from "./components/Modals";
import { CreateProjectView } from "./components/CreateProjectView";
const StudioView = lazy(() =>
  import("./components/studio/StudioView").then((module) => ({ default: module.StudioView })),
);
import { AboutView, LibraryView, ProjectsView, SettingsView, TemplatesView } from "./components/Views";
import { PixelMark } from "./components/icons";
import {
  SEED_PROJECTS,
  TEMPLATES,
  type Project,
  type ProjectKind,
} from "./data/projects";

const PROJECTS_KEY = "pixel_projects_v1";
const SETTINGS_KEY = "pixel_settings_v1";

type ModalState =
  | { kind: "new"; template?: string }
  | { kind: "open" }
  | { kind: "delete"; project: Project }
  | null;

const DEFAULT_SETTINGS: Record<string, boolean> = {
  reduceMotion: false,
  autoSave: true,
  celShading: true,
  showGrid: true,
};

function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return SEED_PROJECTS;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_PROJECTS;
    return parsed.filter((item): item is Project => typeof item?.name === "string" && typeof item?.id === "string");
  } catch {
    return SEED_PROJECTS;
  }
}

function loadSettings(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function slugFolder(name: string) {
  return name.replace(/[^\p{L}\p{N}]+/gu, "");
}

function nowLabel() {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date());
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [settings, setSettings] = useState<Record<string, boolean>>(loadSettings);
  const [history, setHistory] = useState<ViewId[]>(["inicio"]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [maximized, setMaximized] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [studioProject, setStudioProject] = useState<Project | null>(null);
  const [exited, setExited] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLElement>(null);

  const view = history[historyIndex];
  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  useEffect(() => {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (message: string) => setToast({ id: Date.now(), message });

  const navigate = (next: ViewId) => {
    if (next === view) return;
    setHistory((current) => [...current.slice(0, historyIndex + 1), next]);
    setHistoryIndex((index) => index + 1);
    setQuery("");
  };

  const goBack = () => {
    if (canGoBack) setHistoryIndex((index) => index - 1);
  };

  const goForward = () => {
    if (canGoForward) setHistoryIndex((index) => index + 1);
  };

  const filteredProjects = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    if (!term) return projects;
    return projects.filter(
      (project) =>
        project.name.toLocaleLowerCase("pt-BR").includes(term) ||
        project.folder.toLocaleLowerCase("pt-BR").includes(term),
    );
  }, [projects, query]);

  const createProject = ({
    name,
    kind,
    template,
    location,
    openAfter,
  }: {
    name: string;
    kind: ProjectKind;
    template: string;
    location: string;
    openAfter: boolean;
  }) => {
    const option = TEMPLATES.find((item) => item.id === template);
    const project: Project = {
      id: crypto.randomUUID(),
      name,
      folder: `${location}\\${slugFolder(name) || "Projeto"}`,
      updatedLabel: nowLabel(),
      kind,
      cover: option?.cover ?? "cityDay",
      template,
    };
    setProjects((current) => [project, ...current]);
    setModal(null);
    if (openAfter) {
      setStudioProject(project);
      notify(`Projeto “${name}” criado — abrindo...`);
    } else {
      notify(`Projeto “${name}” criado`);
    }
  };

  const duplicateProject = (project: Project) => {
    const copy: Project = {
      ...project,
      id: crypto.randomUUID(),
      name: `${project.name} (cópia)`,
      folder: `${project.folder}_copia`,
      updatedLabel: "Agora",
    };
    setProjects((current) => [copy, ...current]);
    notify(`“${project.name}” duplicado`);
  };

  const deleteProject = (project: Project) => {
    setProjects((current) => current.filter((item) => item.id !== project.id));
    setModal(null);
    notify(`Projeto “${project.name}” excluído`);
  };

  const openProject = (project: Project) => {
    setModal(null);
    setStudioProject(project);
    notify(`Abrindo ${project.name}...`);
  };

  const showFolder = (project: Project) => {
    notify(`Pasta: ${project.folder}`);
  };

  const importFile = async (file: File) => {
    try {
      const data: unknown = JSON.parse(await file.text());
      const record = data as Partial<Project>;
      if (typeof record.name !== "string") throw new Error("invalid");
      const project: Project = {
        id: crypto.randomUUID(),
        name: record.name,
        folder: typeof record.folder === "string" ? record.folder : `D:\\Projetos\\${slugFolder(record.name)}`,
        updatedLabel: "Agora",
        kind: record.kind === "2D" ? "2D" : "3D",
        cover: record.cover ?? "cityNight",
        template: record.template ?? "sandbox",
      };
      setProjects((current) => [project, ...current]);
      notify(`Projeto “${project.name}” importado`);
    } catch {
      notify("Não foi possível importar esse arquivo");
    }
  };

  const toggleSetting = (key: string) => {
    setSettings((current) => ({ ...current, [key]: !current[key] }));
  };

  const resetDemo = () => {
    setProjects(SEED_PROJECTS);
    setSettings(DEFAULT_SETTINGS);
    notify("Demonstração restaurada");
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (studioProject || modal) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLocaleLowerCase();
      if (key === "n") {
        event.preventDefault();
        setModal({ kind: "new" });
      } else if (key === "o") {
        event.preventDefault();
        setModal({ kind: "open" });
      } else if (key === ",") {
        event.preventDefault();
        navigate("config");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, historyIndex, studioProject, modal]);

  const renderView = () => {
    switch (view) {
      case "inicio":
        return (
          <div className="home">
            <HeroBanner />
            <QuickActions
              onNew={() => setModal({ kind: "new" })}
              onOpen={() => setModal({ kind: "open" })}
              onImport={() => fileInputRef.current?.click()}
              onLibrary={() => navigate("biblioteca")}
            />
            <RecentProjects
              projects={filteredProjects.slice(0, 4)}
              query={query}
              onClearQuery={() => setQuery("")}
              onOpen={openProject}
              onDuplicate={duplicateProject}
              onDelete={(project) => setModal({ kind: "delete", project })}
              onShowFolder={showFolder}
              onNew={() => setModal({ kind: "new" })}
              onViewAll={() => navigate("projetos")}
            />
            <BottomPanels
              projectCount={projects.length}
              onNews={() => navigate("sobre")}
              onSettings={() => navigate("config")}
            />
          </div>
        );
      case "projetos":
        return (
          <ProjectsView
            projects={filteredProjects}
            query={query}
            onClearQuery={() => setQuery("")}
            onOpen={openProject}
            onDuplicate={duplicateProject}
            onDelete={(project) => setModal({ kind: "delete", project })}
            onShowFolder={showFolder}
            onNew={() => setModal({ kind: "new" })}
          />
        );
      case "biblioteca":
        return <LibraryView onImport={() => notify("Importação de assets chega na próxima atualização")} />;
      case "modelos":
        return <TemplatesView onUseTemplate={(template) => setModal({ kind: "new", template })} />;
      case "config":
        return <SettingsView settings={settings} onToggle={toggleSetting} onClearData={resetDemo} />;
      case "sobre":
        return <AboutView />;
    }
  };

  return (
    <div className={`desktop${settings.reduceMotion ? " reduce-motion" : ""}`}>
      <div className={`desktop__backdrop${maximized ? " is-max" : ""}`} aria-hidden="true" />

      {studioProject && !exited ? (
        <div style={{ display: minimized ? "none" : undefined }}>
          <Suspense fallback={null}>
            <StudioView
              project={studioProject}
              onExit={() => setStudioProject(null)}
              onMinimize={() => setMinimized(true)}
            />
          </Suspense>
        </div>
      ) : null}

      {exited ? (
        <div className="exit-screen">
          <span className="exit-screen__mark">
            <PixelMark size={58} />
          </span>
          <h1>Até logo!</h1>
          <p>Sua sessão foi encerrada. Seus projetos continuam salvos.</p>
          <button
            type="button"
            className="btn btn--light"
            onClick={() => {
              setExited(false);
              setHistory(["inicio"]);
              setHistoryIndex(0);
            }}
          >
            Reabrir Pixel
          </button>
        </div>
      ) : minimized ? (
        <div className="dock-area">
          <div className="dock">
            <button
              type="button"
              className="dock__item"
              onClick={() => setMinimized(false)}
              aria-label="Restaurar Pixel"
            >
              <PixelMark size={26} />
              <span>Pixel</span>
            </button>
          </div>
          <p className="dock-area__hint">Project Manager minimizado — clique para restaurar</p>
        </div>
      ) : (
        <div className={`window${maximized ? " window--max" : " window--floating"}`}>
          <TitleBar
            query={query}
            onQueryChange={setQuery}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            onBack={goBack}
            onForward={goForward}
            onHome={() => navigate("inicio")}
            onSettings={() => navigate("config")}
            onMinimize={() => setMinimized(true)}
            onMaximize={() => setMaximized((value) => !value)}
            onClose={() => setExited(true)}
            maximized={maximized}
          />

          <div className="workspace">
            <Sidebar active={view} onSelect={navigate} onExit={() => setExited(true)} />
            <main className="content" ref={contentRef}>
              {renderView()}
            </main>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
          event.target.value = "";
        }}
      />

      {modal?.kind === "new" && !exited ? (
        <div style={{ display: minimized ? "none" : undefined }}>
          <CreateProjectView
            initialTemplate={modal.template}
            onCancel={() => setModal(null)}
            onMinimize={() => setMinimized(true)}
            onCreate={createProject}
          />
        </div>
      ) : null}

      {modal?.kind === "open" ? (
        <OpenProjectModal
          projects={projects}
          onClose={() => setModal(null)}
          onOpen={openProject}
          onNew={() => setModal({ kind: "new" })}
        />
      ) : null}

      {modal?.kind === "delete" ? (
        <ConfirmModal
          title="Excluir projeto"
          message={`Tem certeza que deseja excluir “${modal.project.name}”? Essa ação não pode ser desfeita.`}
          confirmLabel="Excluir"
          onConfirm={() => deleteProject(modal.project)}
          onClose={() => setModal(null)}
        />
      ) : null}

      {toast ? (
        <div key={toast.id} className="toast" role="status">
          <span className="toast__dot" />
          {toast.message}
        </div>
      ) : null}
    </div>
  );
}
