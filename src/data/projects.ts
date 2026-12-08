export type ProjectKind = "3D" | "2D";

export type CoverId = "cityDay" | "torii" | "classroom" | "cityNight";

export interface Project {
  id: string;
  name: string;
  folder: string;
  updatedLabel: string;
  kind: ProjectKind;
  cover: CoverId;
  thumbnail?: string;
  template: string;
}

export const SEED_PROJECTS: Project[] = [];

export const SAMPLE_PROJECT_IDS = new Set(["meu-jogo", "projeto-aventura", "jogo-escolar", "projeto-cidade"]);

export const TEMPLATES = [
  {
    id: "empty",
    name: "Projeto Vazio",
    description: "Uma cena limpa, com câmera e iluminação, pronta para você criar do zero.",
    cover: "cityDay" as CoverId,
    thumb: "empty" as const,
    kind: "3D" as ProjectKind,
  },
];
