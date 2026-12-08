import { useEffect, useState } from "react";
import { IconCollapse, IconExpand } from "./icons";

export function TouchModeButton({ className = "" }: { className?: string }) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const update = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    update();
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  const toggle = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen();
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      await orientation.lock?.("landscape").catch(() => undefined);
    } catch {
      // Browsers may reject fullscreen outside a user gesture.
    }
  };

  return (
    <button
      type="button"
      className={`icon-btn touch-mode-btn ${className}`.trim()}
      onClick={toggle}
      aria-label="Modo touch"
      title="Modo touch"
    >
      {active ? <IconCollapse size={17} /> : <IconExpand size={17} />}
    </button>
  );
}
