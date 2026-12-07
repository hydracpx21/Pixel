import type { Project } from "../data/projects";
import { ProjectCard } from "./ProjectCard";
import { IconArrowRight, IconSearch } from "./icons";

interface ProjectGridProps {
  projects: Project[];
  query: string;
  onClearQuery: () => void;
  onOpen: (project: Project) => void;
  onDuplicate: (project: Project) => void;
  onDelete: (project: Project) => void;
  onShowFolder: (project: Project) => void;
  onNew: () => void;
}

export function ProjectGrid({
  projects,
  query,
  onClearQuery,
  onOpen,
  onDuplicate,
  onDelete,
  onShowFolder,
  onNew,
}: ProjectGridProps) {
  if (projects.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-state__icon">
          <IconSearch size={26} />
        </span>
        <h3>Nenhum projeto encontrado</h3>
        <p>
          {query
            ? `Não encontramos nada para “${query}”. Tente outro termo.`
            : "Crie seu primeiro projeto para começar a construir."}
        </p>
        {query ? (
          <button type="button" className="btn btn--ghost" onClick={onClearQuery}>
            Limpar pesquisa
          </button>
        ) : (
          <button type="button" className="btn btn--light" onClick={onNew}>
            Criar projeto
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="project-grid">
      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          onOpen={onOpen}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onShowFolder={onShowFolder}
        />
      ))}
    </div>
  );
}

interface RecentProjectsProps extends ProjectGridProps {
  onViewAll: () => void;
}

export function RecentProjects({ onViewAll, ...gridProps }: RecentProjectsProps) {
  return (
    <section className="section recent">
      <header className="section__header">
        <h2 className="section__title">Projetos Recentes</h2>
        <button type="button" className="link-btn" onClick={onViewAll}>
          Ver todos
          <IconArrowRight size={17} />
        </button>
      </header>
      <ProjectGrid {...gridProps} />
    </section>
  );
}
