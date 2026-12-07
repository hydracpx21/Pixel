import {
  IconArrowLeft,
  IconArrowRight,
  IconClose,
  IconGear,
  IconHome,
  IconMaximize,
  IconMinimize,
  IconSearch,
  PixelMark,
} from "./icons";

interface TitleBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onHome: () => void;
  onSettings: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  maximized: boolean;
}

export function TitleBar({
  query,
  onQueryChange,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onHome,
  onSettings,
  onMinimize,
  onMaximize,
  onClose,
  maximized,
}: TitleBarProps) {
  return (
    <header className="titlebar">
      <div className="titlebar__brand">
        <PixelMark size={38} />
      </div>

      <div className="titlebar__nav">
        <button
          type="button"
          className="icon-btn"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label="Voltar"
          title="Voltar"
        >
          <IconArrowLeft size={21} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onForward}
          disabled={!canGoForward}
          aria-label="Avançar"
          title="Avançar"
        >
          <IconArrowRight size={21} />
        </button>
        <button type="button" className="icon-btn" onClick={onHome} aria-label="Início" title="Início">
          <IconHome size={20} />
        </button>
      </div>

      <label className="searchbar">
        <IconSearch size={19} />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Pesquisar projetos..."
          aria-label="Pesquisar projetos"
        />
        {query ? (
          <button
            type="button"
            className="searchbar__clear"
            onClick={() => onQueryChange("")}
            aria-label="Limpar pesquisa"
          >
            <IconClose size={14} />
          </button>
        ) : null}
      </label>

      <div className="titlebar__spacer" />

      <div className="titlebar__actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onSettings}
          aria-label="Configurações"
          title="Configurações"
        >
          <IconGear size={21} />
        </button>
        <span className="titlebar__divider" />
        <button type="button" className="icon-btn window-btn" onClick={onMinimize} aria-label="Minimizar" title="Minimizar">
          <IconMinimize size={18} />
        </button>
        <button
          type="button"
          className="icon-btn window-btn"
          onClick={onMaximize}
          aria-label={maximized ? "Restaurar" : "Maximizar"}
          title={maximized ? "Restaurar" : "Maximizar"}
        >
          <IconMaximize size={17} />
        </button>
        <button
          type="button"
          className="icon-btn window-btn window-btn--close"
          onClick={onClose}
          aria-label="Fechar"
          title="Fechar"
        >
          <IconClose size={19} />
        </button>
      </div>
    </header>
  );
}
