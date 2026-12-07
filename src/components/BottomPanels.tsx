import { NewsThumb } from "../art/Scenes";
import { IconArrowRight, IconBolt, IconChart, IconMegaphone } from "./icons";

interface BottomPanelsProps {
  projectCount: number;
  onNews: () => void;
  onSettings: () => void;
}

const SHORTCUTS = [
  { keys: "Ctrl + N", label: "Novo Projeto" },
  { keys: "Ctrl + O", label: "Abrir Projeto" },
  { keys: "Ctrl + ,", label: "Configurações" },
];

export function BottomPanels({ projectCount, onNews, onSettings }: BottomPanelsProps) {
  return (
    <div className="bottom-panels">
      <section className="panel stats">
        <header className="panel__header">
          <span className="panel__icon">
            <IconChart size={19} />
          </span>
          <h3 className="panel__title">Estatísticas</h3>
        </header>
        <div className="stats__row">
          <div className="stats__cell">
            <strong>{projectCount}</strong>
            <span>Projetos</span>
          </div>
          <div className="stats__cell">
            <strong>12.5 GB</strong>
            <span>Espaço Usado</span>
          </div>
          <div className="stats__cell">
            <strong>1.0.0</strong>
            <span>Versão</span>
          </div>
        </div>
      </section>

      <section className="panel news">
        <header className="panel__header">
          <span className="panel__icon">
            <IconMegaphone size={19} />
          </span>
          <h3 className="panel__title">Novidades</h3>
          <button type="button" className="link-btn link-btn--sm" onClick={onNews}>
            Ver mais
            <IconArrowRight size={15} />
          </button>
        </header>
        <div className="news__content">
          <div className="news__thumb">
            <NewsThumb className="news__thumb-art" />
          </div>
          <div className="news__text">
            <h4>Nova versão disponível!</h4>
            <p>Melhorias de desempenho, novos recursos e correções de bugs.</p>
          </div>
          <span className="news__date">28/11/2026</span>
        </div>
      </section>

      <section className="panel shortcuts">
        <header className="panel__header">
          <span className="panel__icon">
            <IconBolt size={19} />
          </span>
          <h3 className="panel__title">Atalhos</h3>
        </header>
        <div className="shortcuts__list">
          {SHORTCUTS.map((shortcut) => (
            <button
              key={shortcut.keys}
              type="button"
              className="shortcuts__row"
              onClick={shortcut.label === "Configurações" ? onSettings : undefined}
            >
              <kbd>{shortcut.keys}</kbd>
              <span>{shortcut.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
