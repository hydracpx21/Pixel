import type { ReactNode } from "react";
import {
  IconCube,
  IconFolder,
  IconGear,
  IconGrid,
  IconHomeFilled,
  IconInfo,
  IconLogout,
} from "./icons";

export type ViewId = "inicio" | "projetos" | "biblioteca" | "modelos" | "config" | "sobre";

interface NavItem {
  id: ViewId;
  label: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: "inicio", label: "Início", icon: <IconHomeFilled size={21} /> },
  { id: "projetos", label: "Meus Projetos", icon: <IconFolder size={21} /> },
  { id: "biblioteca", label: "Biblioteca", icon: <IconCube size={21} /> },
  { id: "modelos", label: "Modelos", icon: <IconGrid size={21} /> },
  { id: "config", label: "Configurações", icon: <IconGear size={21} /> },
  { id: "sobre", label: "Sobre", icon: <IconInfo size={21} /> },
];

interface SidebarProps {
  active: ViewId;
  onSelect: (view: ViewId) => void;
  onExit: () => void;
}

export function Sidebar({ active, onSelect, onExit }: SidebarProps) {
  return (
    <aside className="sidebar">
      <nav className="sidebar__nav" aria-label="Navegação principal">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item${active === item.id ? " is-active" : ""}`}
            onClick={() => onSelect(item.id)}
            aria-current={active === item.id ? "page" : undefined}
          >
            <span className="nav-item__icon">{item.icon}</span>
            <span className="nav-item__label">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar__footer">
        <button type="button" className="nav-item nav-item--exit" onClick={onExit}>
          <span className="nav-item__icon">
            <IconLogout size={21} />
          </span>
          <span className="nav-item__label">Sair</span>
        </button>
      </div>
    </aside>
  );
}
