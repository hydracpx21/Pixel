import { useEffect, type ReactNode } from "react";
import type { Project } from "../data/projects";
import { ProjectCover } from "./ProjectCover";
import { IconClose, IconFolder, IconFolderOpen, IconPlus } from "./icons";

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export function Modal({ title, subtitle, onClose, children, footer, wide }: ModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal${wide ? " modal--wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal__header">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <IconClose size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </div>
    </div>
  );
}

interface OpenProjectModalProps {
  projects: Project[];
  onClose: () => void;
  onOpen: (project: Project) => void;
  onNew: () => void;
  onOpenFolder?: () => void;
}

export function OpenProjectModal({ projects, onClose, onOpen, onNew, onOpenFolder }: OpenProjectModalProps) {
  return (
    <Modal
      title="Abrir Projeto"
      subtitle="Selecione um projeto recente para continuar de onde parou."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onNew}>
            <IconPlus size={16} />
            Novo projeto
          </button>
          {onOpenFolder ? (
            <button type="button" className="btn btn--primary" onClick={onOpenFolder}>
              <IconFolderOpen size={16} />
              Abrir pasta local
            </button>
          ) : null}
        </>
      }
    >
      <ul className="open-list">
        {projects.map((project) => (
          <li key={project.id}>
            <button type="button" className="open-list__item" onClick={() => onOpen(project)}>
              <span className="open-list__thumb">
                <ProjectCover cover={project.cover} thumbnail={project.thumbnail} className="open-list__art" />
              </span>
              <span className="open-list__text">
                <strong>{project.name}</strong>
                <span>
                  <IconFolder size={13} />
                  {project.folder}
                </span>
              </span>
              <span className="open-list__badge">{project.kind}</span>
            </button>
          </li>
        ))}
        {projects.length === 0 ? <li className="open-list__empty">Nenhum projeto ainda.</li> : null}
      </ul>
    </Modal>
  );
}

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({ title, message, confirmLabel, onConfirm, onClose }: ConfirmModalProps) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn--danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="confirm-text">{message}</p>
    </Modal>
  );
}
