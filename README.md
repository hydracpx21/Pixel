# Pixel

Editor de jogos com estética anime/dark, construído com React 19, TypeScript, Vite e Three.js.

## Telas

- **Project Manager** — lista de projetos, busca, modelos e ações de contexto.
- **Criar Projeto** — fluxo em duas colunas com tipo 3D/2D, modelos iniciais, renderizador, linguagem e prévia.
- **Studio** — editor 3D com motor próprio (Three.js): hierarquia de cena, transformação, inspetor, câmera perspectiva/ortográfica, sombreamento, grade, timeline, assets, console e monitor de desempenho.

## Scripts

```bash
npm install
npm run dev          # servidor de desenvolvimento (PC)
npm run dev:pc       # servidor de desenvolvimento, versão PC
npm run dev:mobile   # servidor de desenvolvimento, versão celular
npm run typecheck    # verificação de tipos
npm run build:pc     # build da versão PC em dist/pc/
npm run build:mobile # build da versão celular em dist/mobile/
npm run build        # build das duas versões
npm run preview:pc   # serve o build PC
npm run preview:mobile # serve o build celular
```

As duas versões usam o mesmo código e a mesma interface; a separação é apenas de build e de entrada de plataforma (`src/platform.ts`).
