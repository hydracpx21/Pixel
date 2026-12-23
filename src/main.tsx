import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import App from "./App";
import { PIXEL_PLATFORM } from "./platform";
import "./styles.css";
import "./studio.css";
import "./editor-pro.css";
import "./next/theme.css";
import "./next/studio.css";
import "./next/panels.css";

const root = document.getElementById("root")!;
root.dataset.platform = PIXEL_PLATFORM;

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
