export type ProjectKind = "3D" | "2D";

export type CoverId = "cityDay" | "torii" | "classroom" | "cityNight";

export interface Project {
  id: string;
  name: string;
  folder: string;
  updatedLabel: string;
  kind: ProjectKind;
  cover: CoverId;
  template: string;
}

export const SEED_PROJECTS: Project[] = [
  {
    id: "meu-jogo",
    name: "Meu Jogo",
    folder: "D:\\Projetos\\MeuJogo",
    updatedLabel: "Hoje, 19:45",
    kind: "3D",
    cover: "cityDay",
    template: "sandbox",
  },
  {
    id: "projeto-aventura",
    name: "Projeto Aventura",
    folder: "D:\\Projetos\\Aventura",
    updatedLabel: "Ontem, 21:30",
    kind: "2D",
    cover: "torii",
    template: "terrain",
  },
  {
    id: "jogo-escolar",
    name: "Jogo Escolar",
    folder: "D:\\Projetos\\Escolar",
    updatedLabel: "28/11/2026, 16:20",
    kind: "2D",
    cover: "classroom",
    template: "empty",
  },
  {
    id: "projeto-cidade",
    name: "Projeto Cidade",
    folder: "D:\\Projetos\\Cidade",
    updatedLabel: "25/11/2026, 14:10",
    kind: "3D",
    cover: "cityNight",
    template: "sandbox",
  },
];

export const TEMPLATES = [
  {
    id: "empty",
    name: "Vazio",
    description: "Um projeto vazio com uma cena 3D básica para começar do zero.",
    cover: "cityDay" as CoverId,
    thumb: "empty" as const,
    kind: "3D" as ProjectKind,
  },
  {
    id: "scene3d",
    name: "Cena 3D",
    description: "Cubo, chão e iluminação pronta para experimentar.",
    cover: "cityNight" as CoverId,
    thumb: "cube" as const,
    kind: "3D" as ProjectKind,
  },
  {
    id: "scene2d",
    name: "Cena 2D",
    description: "Paisagem 2D com colinas, árvores e câmera configurada.",
    cover: "torii" as CoverId,
    thumb: "scene2d" as const,
    kind: "2D" as ProjectKind,
  },
  {
    id: "game3d",
    name: "Jogo 3D",
    description: "Cenário com torii e cerejeiras para começar seu jogo.",
    cover: "classroom" as CoverId,
    thumb: "torii" as const,
    kind: "3D" as ProjectKind,
  },
];
