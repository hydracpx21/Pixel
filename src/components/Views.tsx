import { useState } from "react";
import type { Project, ProjectKind } from "../data/projects";
import { ProjectGrid } from "./RecentProjects";
import {
  IconArrowRight,
  IconCode,
  IconCube,
  IconDownload,
  IconFolder,
  IconImage,
  IconMusic,
  IconPlus,
  PixelMark,
} from "./icons";

interface ProjectsViewProps {
  projects: Project[];
  query: string;
  onClearQuery: () => void;
  onOpen: (project: Project) => void;
  onDuplicate: (project: Project) => void;
  onDelete: (project: Project) => void;
  onShowFolder: (project: Project) => void;
  onNew: () => void;
}

export function ProjectsView({ projects, query, onClearQuery, onNew, ...cardHandlers }: ProjectsViewProps) {
  const [filter, setFilter] = useState<"todos" | ProjectKind>("todos");
  const filtered = projects.filter((project) => filter === "todos" || project.kind === filter);

  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Meus Projetos</h1>
          <p>
            {projects.length} {projects.length === 1 ? "projeto" : "projetos"} no seu workspace
          </p>
        </div>
        <button type="button" className="btn btn--light" onClick={onNew}>
          <IconPlus size={17} />
          Novo Projeto
        </button>
      </header>

      <div className="filter-row">
        <div className="chips" role="tablist" aria-label="Filtrar projetos">
          {(["todos", "3D", "2D"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={filter === option}
              className={`chip${filter === option ? " is-active" : ""}`}
              onClick={() => setFilter(option)}
            >
              {option === "todos" ? "Todos" : option}
            </button>
          ))}
        </div>
        <span className="filter-row__count">
          {filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}
        </span>
      </div>

      <ProjectGrid
        projects={filtered}
        query={query}
        onClearQuery={onClearQuery}
        onNew={onNew}
        {...cardHandlers}
      />
    </div>
  );
}

const ASSET_CATEGORIES = [
  { name: "Modelos 3D", count: 0, icon: <IconCube size={20} />, tone: "violet" },
  { name: "Texturas", count: 0, icon: <IconImage size={20} />, tone: "blue" },
  { name: "Áudio", count: 0, icon: <IconMusic size={20} />, tone: "amber" },
  { name: "Scripts", count: 0, icon: <IconCode size={20} />, tone: "green" },
];

export function LibraryView({ onImport }: { onImport: () => void }) {
  return (
    <div className="page">
      <header className="page__header">
        <div>
          <h1>Biblioteca</h1>
          <p>Assets prontos para usar nos seus projetos.</p>
        </div>
        <button type="button" className="btn btn--light" onClick={onImport}>
          <IconDownload size={17} />
          Importar asset
        </button>
      </header>

      <div className="asset-categories">
        {ASSET_CATEGORIES.map((category) => (
          <button key={category.name} type="button" className={`asset-category asset-category--${category.tone}`}>
            <span className="asset-category__icon">{category.icon}</span>
            <span className="asset-category__name">{category.name}</span>
            <span className="asset-category__count">{category.count} itens</span>
            <span className="asset-category__arrow">
              <IconArrowRight size={16} />
            </span>
          </button>
        ))}
      </div>

      <section className="section">
        <header className="section__header">
          <h2 className="section__title">Assets Recentes</h2>
        </header>
        <div className="empty-state">
          <span className="empty-state__icon">
            <IconDownload size={24} />
          </span>
          <h3>Nenhum asset importado</h3>
          <p>Importe modelos, texturas, áudios ou scripts para começar sua biblioteca.</p>
          <button type="button" className="btn btn--ghost" onClick={onImport}>
            Importar asset
          </button>
        </div>
      </section>
    </div>
  );
}

interface SettingsViewProps {
  settings: Record<string, boolean>;
  onToggle: (key: string) => void;
  onClearData: () => void;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle${checked ? " is-on" : ""}`}
      onClick={onChange}
    >
      <span className="toggle__thumb" />
    </button>
  );
}

export function SettingsView({ settings, onToggle, onClearData }: SettingsViewProps) {
  return (
    <div className="page page--narrow">
      <header className="page__header">
        <div>
          <h1>Configurações</h1>
          <p>Ajuste o Pixel ao seu jeito de trabalhar.</p>
        </div>
      </header>

      <section className="settings-group">
        <h2>Aparência</h2>
        <div className="settings-row">
          <div>
            <strong>Tema</strong>
            <span>O tema escuro é o padrão do Pixel.</span>
          </div>
          <span className="settings-value">Escuro</span>
        </div>
        <div className="settings-row">
          <div>
            <strong>Reduzir animações</strong>
            <span>Desativa transições e movimentos da interface.</span>
          </div>
          <Toggle checked={settings.reduceMotion} onChange={() => onToggle("reduceMotion")} label="Reduzir animações" />
        </div>
      </section>

      <section className="settings-group">
        <h2>Projetos</h2>
        <div className="settings-row">
          <div>
            <strong>Pasta padrão</strong>
            <span>Onde novos projetos são salvos.</span>
          </div>
          <span className="settings-value settings-value--path">
            <IconFolder size={14} />
            D:\Projetos
          </span>
        </div>
        <div className="settings-row">
          <div>
            <strong>Salvamento automático</strong>
            <span>Salva a cena a cada alteração.</span>
          </div>
          <Toggle checked={settings.autoSave} onChange={() => onToggle("autoSave")} label="Salvamento automático" />
        </div>
      </section>

      <section className="settings-group">
        <h2>Editor</h2>
        <div className="settings-row">
          <div>
            <strong>Sombreamento cel</strong>
            <span>Contorno e sombras no estilo anime.</span>
          </div>
          <Toggle checked={settings.celShading} onChange={() => onToggle("celShading")} label="Sombreamento cel" />
        </div>
        <div className="settings-row">
          <div>
            <strong>Grade do palco</strong>
            <span>Exibe a grade no viewport 3D.</span>
          </div>
          <Toggle checked={settings.showGrid} onChange={() => onToggle("showGrid")} label="Grade do palco" />
        </div>
      </section>

      <section className="settings-group">
        <h2>Dados</h2>
        <div className="settings-row">
          <div>
            <strong>Limpar dados locais</strong>
            <span>Remove os projetos e preferências salvos neste navegador.</span>
          </div>
          <button type="button" className="btn btn--danger btn--sm" onClick={onClearData}>
            Limpar
          </button>
        </div>
      </section>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="page page--narrow">
      <div className="about-hero">
        <span className="about-hero__mark">
          <PixelMark size={54} />
        </span>
        <div>
          <h1>Pixel Engine</h1>
          <p>Um estúdio de mundos 3D com alma de anime.</p>
        </div>
        <span className="about-hero__version">1.0.0</span>
      </div>

      <div className="about-chips">
        <span>React 19</span>
        <span>TypeScript</span>
        <span>Three.js</span>
        <span>WebGL 2</span>
        <span>Vite</span>
      </div>

      <section className="settings-group">
        <h2>Novidades da versão 1.0.0</h2>
        <ul className="changelog">
          <li>Novo Project Manager com biblioteca, modelos e atalhos.</li>
          <li>Sombreamento cel com contorno e luzes suaves.</li>
          <li>Workspace de HUD 2D integrado ao editor 3D.</li>
          <li>Melhorias de desempenho e correções de bugs.</li>
        </ul>
      </section>

      <section className="settings-group">
        <h2>Créditos</h2>
        <div className="settings-row">
          <div>
            <strong>Pixel Engine</strong>
            <span>Feito para criadores de mundos.</span>
          </div>
          <span className="settings-value">© 2026</span>
        </div>
      </section>
    </div>
  );
}
