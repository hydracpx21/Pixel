import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Intro } from "./next/Intro";
import { ProjectManager } from "./next/ProjectManager";
import { buildTemplateProject, type TemplateId } from "./next/templates";
import { SAMPLE_PROJECT_IDS, type Project, type ProjectKind } from "./data/projects";
import { deleteProjectData, deleteSnapshots, loadProjectData, readProjectFile, saveProjectData } from "./engine/pro/persist";
import { clearCredential, collabAction, getCredential, joinCollabSession, saveCollabProfile, saveCredential } from "./engine/collab";
import { IconArrowRight, IconBolt } from "./components/icons";
import { AppUpdateBanner } from "./components/AppUpdateBanner";

const Studio = lazy(() => import("./next/Studio").then((module) => ({ default: module.Studio })));

const PROJECTS_KEY = "pixel_projects_v1";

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

function nowLabel() {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function slug(name: string) {
  return name.replace(/[^\p{L}\p{N}]+/gu, "") || "Projeto";
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [studioProject, setStudioProject] = useState<Project | null>(null);
  const [exited, setExited] = useState(false);
  const [booting, setBooting] = useState(() => {
    try {
      return !sessionStorage.getItem("pixel_intro_seen");
    } catch {
      return true;
    }
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [joinCode] = useState(() => new URLSearchParams(window.location.search).get("join") ?? "");
  const noticeTimer = useRef<number | undefined>(undefined);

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

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  const notify = (message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2800);
  };

  const createProject = async ({ name, kind, template }: { name: string; kind: ProjectKind; template: TemplateId }) => {
    const id = crypto.randomUUID();
    const data = buildTemplateProject(template, name);
    data.name = name;
    await saveProjectData(data, id);
    const project: Project = {
      id,
      name,
      folder: `Projetos/${slug(name)}`,
      updatedLabel: nowLabel(),
      kind,
      cover: template === "empty2d" || template === "hud" ? "torii" : "cityDay",
      template,
    };
    setProjects((current) => [project, ...current]);
    setStudioProject(project);
    notify(`Projeto “${name}” criado`);
  };

  const duplicateProject = async (project: Project) => {
    const id = crypto.randomUUID();
    const data = await loadProjectData(project.id);
    if (data) await saveProjectData({ ...data, name: `${project.name} (cópia)` }, id);
    const copy: Project = {
      ...project,
      id,
      name: `${project.name} (cópia)`,
      folder: `${project.folder}_copia`,
      updatedLabel: nowLabel(),
    };
    setProjects((current) => [copy, ...current]);
    notify(`“${project.name}” duplicado`);
  };

  const deleteProject = (project: Project) => {
    setProjects((current) => current.filter((item) => item.id !== project.id));
    void deleteProjectData(project.id);
    void deleteSnapshots(project.id);
    const credential = getCredential(project.id);
    if (credential) {
      void collabAction(credential, "close").catch(() => collabAction(credential, "leave").catch(() => undefined));
    }
    clearCredential(project.id);
    notify(`Projeto “${project.name}” excluído`);
  };

  const joinCollab = async (code: string, name: string) => {
    const profile = saveCollabProfile(name);
    const payload = await joinCollabSession(code, profile);
    if (!payload.project) throw new Error("A sessão não possui dados de projeto.");
    const id = `collab-${payload.session.id}`;
    await saveProjectData(payload.project, id);
    saveCredential({
      sessionId: payload.session.id,
      token: payload.token,
      code: payload.session.code,
      projectId: id,
    });
    const project: Project = {
      id,
      name: `${payload.session.projectName} · ${payload.session.code}`,
      folder: `Sessões/${payload.session.code}`,
      updatedLabel: nowLabel(),
      kind: payload.project.scenes.some((scene) => scene.workspace === "3d") ? "3D" : "2D",
      cover: "cityNight",
      template: "empty3d",
    };
    setProjects((current) => [project, ...current.filter((item) => item.id !== id)]);
    setStudioProject(project);
    if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
    notify(`Conectado à sessão ${payload.session.code}`);
  };

  const importProject = async (file: File) => {
    const data = await readProjectFile(file);
    const id = crypto.randomUUID();
    await saveProjectData(data, id);
    const project: Project = {
      id,
      name: data.name || "Projeto importado",
      folder: `Projetos/${slug(data.name || "Projeto")}`,
      updatedLabel: nowLabel(),
      kind: data.scenes.some((scene) => scene.workspace === "3d") ? "3D" : "2D",
      cover: "cityNight",
      template: "empty3d",
    };
    setProjects((current) => [project, ...current]);
    notify(`Projeto “${project.name}” importado`);
  };

  const updateProjectThumbnail = (projectId: string, thumbnail: string) => {
    setProjects((current) =>
      current.map((project) =>
        project.id === projectId ? { ...project, thumbnail, updatedLabel: nowLabel() } : project,
      ),
    );
  };

  if (exited) {
    return (
      <div className="re-exit">
        <div className="re-exit__mark">PE</div>
        <h1>Sessão encerrada</h1>
        <p>Seus projetos continuam salvos neste navegador.</p>
        <button
          type="button"
          className="re-btn re-btn--primary"
          onClick={() => {
            setExited(false);
            setStudioProject(null);
          }}
        >
          Reabrir Pixel Engine <IconArrowRight size={15} />
        </button>
      </div>
    );
  }

  return (
    <>
      {booting ? (
        <Intro
          onDone={() => {
            setBooting(false);
            try {
              sessionStorage.setItem("pixel_intro_seen", "1");
            } catch {
              /* session storage unavailable */
            }
          }}
        />
      ) : null}
      {studioProject ? (
        <Suspense fallback={<div className="re-boot"><span className="re-boot__mark">PE</span><p>Abrindo estúdio…</p></div>}>
          <Studio
            project={studioProject}
            onExit={() => setStudioProject(null)}
            onNewProject={() => { setStudioProject(null); }}
            onThumbnail={(thumbnail) => updateProjectThumbnail(studioProject.id, thumbnail)}
          />
        </Suspense>
      ) : (
        <ProjectManager
          projects={projects}
          onCreate={createProject}
          onOpen={(project) => setStudioProject(project)}
          onDuplicate={(project) => void duplicateProject(project)}
          onDelete={deleteProject}
          onImport={importProject}
          onExit={() => setExited(true)}
          onJoin={joinCollab}
          initialJoinCode={joinCode}
        />
      )}

      {notice ? (
        <div className="re-toast re-toast--app" role="status">
          <IconBolt size={14} />
          {notice}
        </div>
      ) : null}
      <AppUpdateBanner />
    </>
  );
}
