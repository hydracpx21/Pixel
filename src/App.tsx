import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { HeroBanner } from "./components/HeroBanner";
import { QuickActions } from "./components/QuickActions";
import { RecentProjects } from "./components/RecentProjects";
import { Sidebar, type ViewId } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { ConfirmModal, OpenProjectModal } from "./components/Modals";
import { CreateProjectView } from "./components/CreateProjectView";
const StudioView = lazy(() =>
  import("./components/studio/StudioView").then((module) => ({ default: module.StudioView })),
);
import { AboutView, LibraryView, ProjectsView, SettingsView } from "./components/Views";
import {
  SAMPLE_PROJECT_IDS,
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
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Project =>
        typeof item?.name === "string" &&
        typeof item?.id === "string" &&
        !SAMPLE_PROJECT_IDS.has(item.id),
    );
  } catch {
    return [];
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
  const [studioProject, setStudioProject] = useState<Project | null>(null);
  const [exited, setExited] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLElement>(null);

  const view = history[historyIndex];

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      try {
        const slim = projects.map((project) => {
          const copy = { ...project };
          delete copy.thumbnail;
          return copy;
        });
        localStorage.setItem(PROJECTS_KEY, JSON.stringify(slim));
      } catch {
        /* project data still lives in IndexedDB */
      }
    }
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
  }: {
    name: string;
    kind: ProjectKind;
    template: string;
    location: string;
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
    setStudioProject(project);
    notify(`Projeto “${name}” criado — abrindo...`);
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

  const updateProjectThumbnail = (projectId: string, thumbnail: string) => {
    setProjects((current) =>
      current.map((project) =>
        project.id === projectId ? { ...project, thumbnail, updatedLabel: nowLabel() } : project,
      ),
    );
  };

  const openProject = (project: Project) => {
    setModal(null);
    setStudioProject(project);
    notify(`Abrindo ${project.name}...`);
  };

  const openProjectFolder = async () => {
    type FolderHandle = {
      name: string;
      getFileHandle: (name: string) => Promise<{ getFile: () => Promise<File> }>;
    };
    const picker = (window as unknown as { showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FolderHandle> }).showDirectoryPicker;
    if (!picker) {
      notify("Abrir pasta local está disponível no Chrome do PC.");
      return;
    }
    try {
      const handle = await picker({ mode: "read" });
      let manifest: Partial<Project> | null = null;
      for (const name of ["project.realengine.json", "project.json"]) {
        try {
          const file = await handle.getFileHandle(name);
          manifest = JSON.parse(await (await file.getFile()).text()) as Partial<Project>;
          break;
        } catch {
          /* try the next manifest name */
        }
      }
      if (!manifest || typeof manifest.name !== "string") throw new Error("manifest ausente");
      const project: Project = {
        id: crypto.randomUUID(),
        name: manifest.name,
        folder: handle.name,
        updatedLabel: "Agora",
        kind: manifest.kind === "2D" ? "2D" : "3D",
        cover: manifest.cover ?? "cityNight",
        thumbnail: typeof manifest.thumbnail === "string" && manifest.thumbnail.startsWith("data:image/") ? manifest.thumbnail : undefined,
        template: manifest.template ?? "empty",
      };
      setProjects((current) => [project, ...current]);
      setModal(null);
      setStudioProject(project);
      notify(`Pasta “${handle.name}” aberta`);
    } catch {
      notify("A pasta selecionada não contém um projeto Real Engine.");
    }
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
        thumbnail: typeof record.thumbnail === "string" && record.thumbnail.startsWith("data:image/") ? record.thumbnail : undefined,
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
    setProjects([]);
    setSettings(DEFAULT_SETTINGS);
    notify("Dados locais limpos");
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

  const heroProject = projects.find((project) => project.thumbnail);

  const renderView = () => {
    switch (view) {
      case "inicio":
        return (
          <div className="home">
            <HeroBanner cover={heroProject?.thumbnail} projectName={heroProject?.name} />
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
      case "config":
        return <SettingsView settings={settings} onToggle={toggleSetting} onClearData={resetDemo} />;
      case "sobre":
        return <AboutView />;
    }
  };

  return (
    <div className={`desktop${settings.reduceMotion ? " reduce-motion" : ""}`}>
      <div className="desktop__backdrop is-max" aria-hidden="true" />

      {studioProject && !exited ? (
        <div>
          <Suspense fallback={null}>
            <StudioView
              project={studioProject}
              onExit={() => setStudioProject(null)}
              onNewProject={() => { setStudioProject(null); setModal({ kind: "new" }); }}
              onThumbnail={(thumbnail) => updateProjectThumbnail(studioProject.id, thumbnail)}
            />
          </Suspense>
        </div>
      ) : null}

      {exited ? (
        <div className="exit-screen">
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
            Reabrir Real Engine
          </button>
        </div>
      ) : (
        <div className="window window--max">
          <TitleBar
            query={query}
            onQueryChange={setQuery}
            onSettings={() => navigate("config")}
            onClose={() => setExited(true)}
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
        <div>
          <CreateProjectView
            onCancel={() => setModal(null)}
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
          onOpenFolder={() => void openProjectFolder()}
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
