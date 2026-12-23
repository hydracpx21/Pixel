import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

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
            rollupOptions: { input: "player.html" },
          },
        }
      : platform
        ? { build: { outDir: `dist/${platform}`, emptyOutDir: true } }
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
