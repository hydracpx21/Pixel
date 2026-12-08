import { useEffect, useState } from "react";
import { IconCollapse, IconExpand } from "./icons";

export function TouchModeButton({ className = "" }: { className?: string }) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const update = () => {
      setActive(Boolean(document.fullscreenElement));
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    };
    document.addEventListener("fullscreenchange", update);
    update();
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggle = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const root = document.documentElement;
        await root.requestFullscreen({ navigationUI: "hide" });
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
        };
        await orientation.lock?.("landscape").catch(() => undefined);
      }
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    } catch {
      // Browsers may reject fullscreen outside a user gesture.
    }
  };

  return (
    <button
      type="button"
      className={`icon-btn touch-mode-btn ${className}`.trim()}
      onClick={toggle}
      aria-label={active ? "Sair da tela cheia" : "Tela cheia"}
      title={active ? "Sair da tela cheia" : "Tela cheia"}
    >
      {active ? <IconCollapse size={17} /> : <IconExpand size={17} />}
    </button>
  );
}
