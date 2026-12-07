import { useEffect, useRef, useState } from "react";
import { Preview2D, PreviewLandscape, TEMPLATE_THUMBS } from "../art/CreateArt";
import { TEMPLATES, type ProjectKind } from "../data/projects";
import {
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconCode,
  IconCube,
  IconFolder,
  IconFolderOpen,
  IconImage,
  IconMinimize,
  IconMonitor,
  IconPlus,
  PixelMark,
} from "./icons";

const RENDERERS = ["Vulkan (Recomendado)", "OpenGL", "WebGPU"];
const LANGUAGES = ["GDScript (Padrão)", "TypeScript", "C#"];

const FEATURES: Record<string, string[]> = {
  empty: ["Cena 3D padrão", "Câmera configurada", "Ambiente básico"],
  scene3d: ["Cubo de exemplo", "Câmera configurada", "Iluminação pronta"],
  scene2d: ["Cena 2D padrão", "Câmera 2D configurada", "Ambiente básico"],
  game3d: ["Cenário com torii", "Câmera configurada", "Iluminação pronta"],
};

const DESCRIPTIONS: Record<string, string> = {
  empty: "Um projeto vazio com uma cena 3D básica para você começar a desenvolver suas ideias.",
  scene3d: "Uma cena 3D com cubo, chão e iluminação pronta para você experimentar.",
  scene2d: "Uma cena 2D com colinas, árvores e câmera configurada para começar rápido.",
  game3d: "Um cenário 3D com torii e cerejeiras para dar o primeiro passo no seu jogo.",
};

interface CreateProjectViewProps {
  initialTemplate?: string;
  onCancel: () => void;
  onMinimize: () => void;
  onCreate: (payload: {
    name: string;
    kind: ProjectKind;
    template: string;
    location: string;
    openAfter: boolean;
  }) => void;
}

export function CreateProjectView({ initialTemplate, onCancel, onMinimize, onCreate }: CreateProjectViewProps) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("D:\\Projetos");
  const [kind, setKind] = useState<ProjectKind>(
    TEMPLATES.find((item) => item.id === initialTemplate)?.kind ?? "3D",
  );
  const [template, setTemplate] = useState(initialTemplate ?? "empty");
  const [renderer, setRenderer] = useState(RENDERERS[0]);
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [openAfter, setOpenAfter] = useState(true);
  const [error, setError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const chooseKind = (next: ProjectKind) => {
    setKind(next);
    if (next === "2D" && template !== "scene2d") setTemplate("scene2d");
    if (next === "3D" && template === "scene2d") setTemplate("empty");
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(true);
      nameRef.current?.focus();
      return;
    }
    onCreate({ name: trimmed, kind, template, location: location.trim() || "D:\\Projetos", openAfter });
  };

  const features = FEATURES[template] ?? FEATURES.empty;
  const description = DESCRIPTIONS[template] ?? DESCRIPTIONS.empty;

  return (
    <div className="create" role="dialog" aria-modal="true" aria-label="Criar Novo Projeto">
      <header className="create__titlebar">
        <div className="create__brand">
          <PixelMark size={34} />
        </div>
        <h1 className="create__title">Criar Novo Projeto</h1>
        <div className="create__controls">
          <button type="button" className="icon-btn window-btn" onClick={onMinimize} aria-label="Minimizar" title="Minimizar">
            <IconMinimize size={18} />
          </button>
          <button type="button" className="icon-btn window-btn" onClick={onCancel} aria-label="Fechar" title="Fechar">
            <IconClose size={19} />
          </button>
        </div>
      </header>

      <div className="create__body">
        <div className="create-form">
          <div className="create-field">
            <label className="create-label" htmlFor="project-name">
              Nome do Projeto
            </label>
            <input
              ref={nameRef}
              id="project-name"
              className={`create-input${error ? " is-invalid" : ""}`}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(false);
              }}
              onKeyDown={(event) => event.key === "Enter" && submit()}
              placeholder="Digite o nome do seu projeto..."
              maxLength={48}
            />
            {error ? <span className="create-error">Digite um nome para o projeto.</span> : null}
          </div>

          <div className="create-field">
            <label className="create-label" htmlFor="project-location">
              Localização
            </label>
            <div className="path-field">
              <div className="path-field__box">
                <span className="path-field__icon">
                  <IconFolder size={20} />
                </span>
                <input
                  id="project-location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="D:\Projetos"
                />
              </div>
              <button type="button" className="path-field__browse" aria-label="Escolher pasta" title="Escolher pasta">
                <IconFolderOpen size={20} />
              </button>
            </div>
          </div>

          <div className="create-field">
            <span className="create-label">Tipo de Projeto</span>
            <div className="type-grid" role="radiogroup" aria-label="Tipo de projeto">
              <button
                type="button"
                role="radio"
                aria-checked={kind === "3D"}
                className={`type-card${kind === "3D" ? " is-selected" : ""}`}
                onClick={() => chooseKind("3D")}
              >
                <IconCube size={38} />
                <strong>3D</strong>
                <span>Cenários e jogos em 3D</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={kind === "2D"}
                className={`type-card${kind === "2D" ? " is-selected" : ""}`}
                onClick={() => chooseKind("2D")}
              >
                <IconImage size={38} />
                <strong>2D</strong>
                <span>Jogos e aplicações 2D</span>
              </button>
            </div>
          </div>

          <div className="create-field">
            <span className="create-label">Modelo Inicial</span>
            <div className="model-grid" role="radiogroup" aria-label="Modelo inicial">
              {TEMPLATES.map((item) => {
                const ItemThumb = TEMPLATE_THUMBS[item.thumb];
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={template === item.id}
                    className={`model-card${template === item.id ? " is-selected" : ""}`}
                    onClick={() => setTemplate(item.id)}
                  >
                    <span className="model-card__thumb">
                      <ItemThumb className="model-card__art" />
                    </span>
                    <span className="model-card__name">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="create-field">
            <label className="create-label" htmlFor="project-renderer">
              Renderizador Gráfico
            </label>
            <div className="select-field">
              <span className="select-field__icon">
                <IconMonitor size={20} />
              </span>
              <select id="project-renderer" value={renderer} onChange={(event) => setRenderer(event.target.value)}>
                {RENDERERS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
              <span className="select-field__chevron">
                <IconChevronDown size={18} />
              </span>
            </div>
          </div>

          <div className="create-field">
            <label className="create-label" htmlFor="project-language">
              Linguagem de Programação
            </label>
            <div className="select-field">
              <span className="select-field__icon">
                <IconCode size={20} />
              </span>
              <select id="project-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                {LANGUAGES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
              <span className="select-field__chevron">
                <IconChevronDown size={18} />
              </span>
            </div>
          </div>

          <label className="create-checkbox">
            <input type="checkbox" checked={openAfter} onChange={() => setOpenAfter((value) => !value)} />
            <span className="create-checkbox__box">
              <IconCheck size={14} />
            </span>
            Abrir o projeto após a criação
          </label>
        </div>

        <aside className="create-preview">
          <div className="create-preview__media">
            {kind === "2D" ? (
              <Preview2D className="create-preview__art" />
            ) : (
              <PreviewLandscape className="create-preview__art" />
            )}
          </div>
          <div className="create-preview__body">
            <h2>Projeto {kind}</h2>
            <p>{description}</p>
            <div className="create-preview__divider" />
            <h3>Recursos incluídos:</h3>
            <ul>
              {features.map((feature) => (
                <li key={feature}>
                  <IconCheck size={18} />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <footer className="create__footer">
        <button type="button" className="create-cancel" onClick={onCancel}>
          <IconArrowLeft size={20} />
          Cancelar
        </button>
        <button type="button" className="create-submit" onClick={submit}>
          <IconPlus size={22} />
          Criar Projeto
        </button>
      </footer>
    </div>
  );
}
