import type { UIComponent, UIKind } from "./types";

export interface UIResourceDefinition {
  kind: UIKind;
  label: string;
  description: string;
  nodeType: "ui" | "camera";
}

export const UI_RESOURCES: UIResourceDefinition[] = [
  { kind: "sprite", label: "Sprite", description: "Sprite 2D com textura e cor", nodeType: "ui" },
  { kind: "image", label: "Imagem", description: "Imagem com textura importada", nodeType: "ui" },
  { kind: "text", label: "Texto", description: "Rótulo de texto configurável", nodeType: "ui" },
  { kind: "button", label: "Botão", description: "Botão clicável com texto", nodeType: "ui" },
  { kind: "panel", label: "Painel", description: "Fundo de interface com borda", nodeType: "ui" },
  { kind: "container", label: "Container", description: "Agrupa e recorta elementos filhos", nodeType: "ui" },
  { kind: "progress", label: "Barra de progresso", description: "Valor de 0 a 100 com preenchimento", nodeType: "ui" },
  { kind: "scrollbar", label: "Barra de rolagem", description: "Controle de rolagem horizontal ou vertical", nodeType: "ui" },
  { kind: "textfield", label: "Campo de texto", description: "Entrada de texto editável", nodeType: "ui" },
  { kind: "checkbox", label: "Checkbox", description: "Marcador booleano", nodeType: "ui" },
  { kind: "radio", label: "Radio button", description: "Seleção entre opções", nodeType: "ui" },
  { kind: "slider", label: "Slider", description: "Controle deslizante numérico", nodeType: "ui" },
  { kind: "tilemap", label: "TileMap", description: "Grade de tiles com padrão editável", nodeType: "ui" },
  { kind: "camera2d", label: "Câmera 2D", description: "Câmera ortográfica da cena", nodeType: "camera" },
  { kind: "animation2d", label: "Animação 2D", description: "Reprodutor de quadros 2D", nodeType: "ui" },
  { kind: "shape", label: "Forma", description: "Retângulo ou elipse vetorial", nodeType: "ui" },
];

const base = (kind: UIKind): UIComponent => ({
  kind,
  width: 220,
  height: 64,
  text: "",
  textureId: null,
  color: "#e8eefc",
  background: "#1a2233",
  borderColor: "#35445c",
  borderWidth: 1,
  radius: 6,
  fontSize: 18,
  fontWeight: 500,
  align: "center",
  value: 50,
  min: 0,
  max: 100,
  step: 1,
  checked: false,
  options: ["Opção A", "Opção B", "Opção C"],
  selected: 0,
  direction: "horizontal",
  scrollValue: 0.25,
  tileSize: 32,
  tileColumns: 12,
  tileRows: 8,
  tiles: [],
  animationClipId: null,
  frameRate: 8,
  frames: [],
  shape: "rect",
  opacity: 1,
});

export function createUIComponent(kind: UIKind): UIComponent {
  const component = base(kind);
  switch (kind) {
    case "sprite":
      return { ...component, width: 160, height: 160, background: "#3b82f6", radius: 8 };
    case "image":
      return { ...component, width: 240, height: 160, background: "#0f172a" };
    case "text":
      return { ...component, width: 280, height: 42, text: "Novo texto", background: "transparent", borderWidth: 0, fontSize: 22, align: "left" };
    case "button":
      return { ...component, width: 200, height: 52, text: "Botão", background: "#2563eb", borderColor: "#3b82f6", radius: 8, fontWeight: 600 };
    case "panel":
      return { ...component, width: 360, height: 240, background: "#111827", borderColor: "#263247", radius: 10 };
    case "container":
      return { ...component, width: 420, height: 280, background: "#0b1220", borderColor: "#2b3b55", radius: 10 };
    case "progress":
      return { ...component, width: 280, height: 22, background: "#1e293b", color: "#3b82f6", radius: 11, value: 62 };
    case "scrollbar":
      return { ...component, width: 240, height: 16, background: "#1e293b", color: "#64748b", radius: 8, direction: "horizontal" };
    case "textfield":
      return { ...component, width: 280, height: 46, text: "Digite aqui", background: "#0b1220", borderColor: "#334155", align: "left", fontSize: 16 };
    case "checkbox":
      return { ...component, width: 240, height: 32, text: "Opção", background: "transparent", borderWidth: 0, align: "left", checked: true };
    case "radio":
      return { ...component, width: 280, height: 100, background: "transparent", borderWidth: 0, align: "left", options: ["Opção A", "Opção B", "Opção C"], selected: 0 };
    case "slider":
      return { ...component, width: 280, height: 34, background: "#1e293b", color: "#3b82f6", value: 42 };
    case "tilemap":
      return {
        ...component,
        width: 384,
        height: 256,
        background: "#0f172a",
        tileSize: 32,
        tileColumns: 12,
        tileRows: 8,
        tiles: Array.from({ length: 96 }, (_, index) => (index % 7 === 0 || index % 11 === 0 ? 1 : 0)),
      };
    case "animation2d":
      return { ...component, width: 160, height: 160, background: "#1e293b", frames: [], frameRate: 8 };
    case "shape":
      return { ...component, width: 200, height: 140, background: "#3b82f6", borderWidth: 0, shape: "rect" };
    default:
      return component;
  }
}
