import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const manualChunks = (id: string) => {
  if (!id.includes("node_modules")) return undefined;
  if (id.includes("node_modules/three")) return "vendor-three";
  if (id.includes("node_modules/react")) return "vendor-react";
  if (id.includes("node_modules/cannon-es") || id.includes("node_modules/planck")) return "vendor-physics";
  return undefined;
};

export default defineConfig(({ mode }) => {
  const platform = mode === "mobile" ? "mobile" : mode === "pc" ? "pc" : null;
  const player = mode === "player";

  return {
    plugins: [react()],
    ...(player
      ? {
          base: "./",
          build: {
            outDir: "dist/player",
            emptyOutDir: true,
            rollupOptions: { input: "player.html", output: { manualChunks } },
          },
        }
      : platform
        ? { build: { outDir: `dist/${platform}`, emptyOutDir: true, rollupOptions: { output: { manualChunks } } } }
        : {}),
    server: {
      host: "0.0.0.0",
      port: 12000,
      strictPort: false,
      allowedHosts: [".prod-runtime.all-hands.dev"],
      proxy: {
        "/api": { target: "http://127.0.0.1:12001", changeOrigin: true },
        "/ws": { target: "ws://127.0.0.1:12001", ws: true },
      },
    },
  };
});
