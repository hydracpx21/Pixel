import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const platform = mode === "mobile" ? "mobile" : mode === "pc" ? "pc" : null;

  return {
    plugins: [react()],
    ...(platform ? { build: { outDir: `dist/${platform}`, emptyOutDir: true } } : {}),
    server: {
      host: "0.0.0.0",
      port: 12000,
      strictPort: false,
      allowedHosts: [".prod-runtime.all-hands.dev"],
    },
  };
});
