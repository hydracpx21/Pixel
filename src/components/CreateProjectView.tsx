import { useEffect, useRef, useState } from "react";
import { TouchModeButton } from "./TouchModeButton";
import { Preview2D, PreviewLandscape } from "../art/CreateArt";
import type { ProjectKind } from "../data/projects";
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
  IconMonitor,
  IconPlus,
} from "./icons";

const RENDERERS = ["Vulkan (Recomendado)", "OpenGL", "WebGPU"];
const LANGUAGES = ["GDScript (Padrão)", "TypeScript", "C#"];

const FEATURES = ["Cena limpa, sem conteúdo de exemplo", "Câmera configurada", "Iluminação básica"];
const DESCRIPTION = "Um projeto limpo para começar do zero. O editor abre automaticamente após a criação.";

type DirectoryHandleLike = {
  name: string;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<DirectoryHandleLike>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<{ createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }>;
};

function projectSlug(name: string) {
  return name.replace(/[^\p{L}\p{N}]+/gu, "") || "Projeto";
}

interface CreateProjectViewProps {
  onCancel: () => void;
  onCreate: (payload: {
    name: string;
    kind: ProjectKind;
    template: string;
    location: string;
  }) => void | Promise<void>;
}

export function CreateProjectView({ onCancel, onCreate }: CreateProjectViewProps) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("D:\\Projetos");
  const [kind, setKind] = useState<ProjectKind>("3D");
  const [renderer, setRenderer] = useState(RENDERERS[0]);
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [error, setError] = useState(false);
  const [folderHandle, setFolderHandle] = useState<DirectoryHandleLike | null>(null);
  const [folderMessage, setFolderMessage] = useState("");
  const [creating, setCreating] = useState(false);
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

  const chooseKind = (next: ProjectKind) => setKind(next);

  const chooseFolder = async () => {
    const picker = (window as unknown as { showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<DirectoryHandleLike> }).showDirectoryPicker;
    if (!picker) {
      setFolderMessage("Seleção de pasta real indisponível neste navegador. Digite o caminho ou use o Chrome no PC.");
      return;
    }
    try {
      const handle = await picker({ mode: "readwrite" });
      setFolderHandle(handle);
      setLocation(handle.name);
      setFolderMessage(`Pasta local conectada: ${handle.name}`);
    } catch {
      setFolderMessage("Seleção de pasta cancelada.");
    }
  };

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(true);
      nameRef.current?.focus();
      return;
    }
    if (creating) return;
    setCreating(true);
    try {
      if (folderHandle) {
        const directory = await folderHandle.getDirectoryHandle(projectSlug(trimmed), { create: true });
        const file = await directory.getFileHandle("project.realengine.json", { create: true });
        const writable = await file.createWritable();
        await writable.write(JSON.stringify({ name: trimmed, kind, version: 1, createdAt: new Date().toISOString() }, null, 2));
        await writable.close();
      }
      await onCreate({
        name: trimmed,
        kind,
        template: "empty",
        location: folderHandle?.name || location.trim() || "D:\\Projetos",
      });
    } catch {
      setFolderMessage("Não foi possível criar a pasta do projeto. Verifique a permissão de escrita.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="create" role="dialog" aria-modal="true" aria-label="Criar Novo Projeto">
      <header className="create__titlebar">
        <h1 className="create__title">Criar Novo Projeto</h1>
        <div className="create__controls">
          <TouchModeButton />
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
                  onChange={(event) => {
                    setLocation(event.target.value);
                    setFolderHandle(null);
                    setFolderMessage("");
                  }}
                  placeholder="D:\Projetos"
                />
              </div>
              <button type="button" className="path-field__browse" onClick={() => void chooseFolder()} aria-label="Escolher pasta" title="Escolher pasta local">
                <IconFolderOpen size={20} />
              </button>
            </div>
            <span className="create-folder-hint">{folderMessage || "No Chrome do PC, escolha uma pasta real; o projeto será criado dentro dela."}</span>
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
            <p>{DESCRIPTION}</p>
            <div className="create-preview__divider" />
            <h3>Recursos incluídos:</h3>
            <ul>
              {FEATURES.map((feature) => (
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
        <button type="button" className="create-cancel" onClick={onCancel} disabled={creating}>
          <IconArrowLeft size={20} />
          Cancelar
        </button>
        <button type="button" className="create-submit" onClick={submit} disabled={creating}>
          <IconPlus size={22} />
          Criar Projeto
        </button>
      </footer>
    </div>
  );
}
