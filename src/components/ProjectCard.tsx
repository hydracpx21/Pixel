import { useEffect, useRef, useState } from "react";
import type { Project } from "../data/projects";
import { ProjectCover } from "./ProjectCover";
import {
  IconCamera,
  IconClock,
  IconDots,
  IconFolder,
  IconFolderOpen,
  IconLayers,
  IconPlay,
  IconTrash,
} from "./icons";

interface ProjectCardProps {
  project: Project;
  onOpen: (project: Project) => void;
  onDuplicate: (project: Project) => void;
  onDelete: (project: Project) => void;
  onShowFolder: (project: Project) => void;
}

export function ProjectCard({ project, onOpen, onDuplicate, onDelete, onShowFolder }: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const run = (action: (project: Project) => void) => {
    setMenuOpen(false);
    action(project);
  };

  return (
    <article
      className="project-card"
      onClick={() => onOpen(project)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(project);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Abrir ${project.name}`}
    >
      <div className="project-card__thumb">
        <ProjectCover cover={project.cover} thumbnail={project.thumbnail} className="project-card__cover" />
        {project.thumbnail ? <span className="project-card__scene-tag"><IconCamera size={12} /> Cena atual</span> : null}
        <span className="project-card__badge">{project.kind}</span>
        <span className="project-card__shade" />
      </div>

      <div className="project-card__body">
        <h3 className="project-card__title">{project.name}</h3>
        <p className="project-card__meta">
          <IconFolder size={14} />
          <span className="truncate">{project.folder}</span>
        </p>

        <div className="project-card__footer">
          <p className="project-card__meta">
            <IconClock size={14} />
            <span>{project.updatedLabel}</span>
          </p>

          <div className="project-card__menu" ref={menuRef}>
            <button
              type="button"
              className={`dots-btn${menuOpen ? " is-open" : ""}`}
              aria-label={`Opções de ${project.name}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={(event) => {
                event.stopPropagation();
                setMenuOpen((open) => !open);
              }}
            >
              <IconDots size={19} />
            </button>

            {menuOpen ? (
              <div className="menu" role="menu" onClick={(event) => event.stopPropagation()}>
                <button type="button" role="menuitem" onClick={() => run(onOpen)}>
                  <IconPlay size={16} />
                  Abrir projeto
                </button>
                <button type="button" role="menuitem" onClick={() => run(onShowFolder)}>
                  <IconFolderOpen size={16} />
                  Mostrar na pasta
                </button>
                <button type="button" role="menuitem" onClick={() => run(onDuplicate)}>
                  <IconLayers size={16} />
                  Duplicar
                </button>
                <div className="menu__sep" />
                <button
                  type="button"
                  role="menuitem"
                  className="menu__danger"
                  onClick={() => run(onDelete)}
                >
                  <IconTrash size={16} />
                  Excluir
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
