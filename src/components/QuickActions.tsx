import type { ReactNode } from "react";
import { IconChevronRight, IconDownload, IconFolderOpen, IconLayers, IconPlus } from "./icons";

interface QuickActionsProps {
  onNew: () => void;
  onOpen: () => void;
  onImport: () => void;
  onLibrary: () => void;
}

function ActionCard({
  variant,
  icon,
  label,
  onClick,
}: {
  variant?: "primary";
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`action-card${variant === "primary" ? " action-card--primary" : ""}`}
      onClick={onClick}
    >
      <span className="action-card__icon">{icon}</span>
      <span className="action-card__label">{label}</span>
      <span className="action-card__chevron">
        <IconChevronRight size={20} />
      </span>
    </button>
  );
}

export function QuickActions({ onNew, onOpen, onImport, onLibrary }: QuickActionsProps) {
  return (
    <div className="quick-actions">
      <ActionCard variant="primary" icon={<IconPlus size={20} />} label="Novo Projeto" onClick={onNew} />
      <ActionCard icon={<IconFolderOpen size={22} />} label="Abrir Projeto" onClick={onOpen} />
      <ActionCard icon={<IconDownload size={22} />} label="Importar Projeto" onClick={onImport} />
      <ActionCard icon={<IconLayers size={22} />} label="Biblioteca de Assets" onClick={onLibrary} />
    </div>
  );
}
