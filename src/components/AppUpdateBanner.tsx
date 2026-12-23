import { useEffect, useState } from "react";
import { applyAppUpdate, APP_VERSION, fetchLatestUpdate, isAndroidApp, type AppUpdate } from "../engine/appUpdates";

const DISMISS_KEY = "pixel_update_dismissed";

const sizeLabel = (bytes?: number) => {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export function AppUpdateBanner() {
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    const check = async () => {
      const next = await fetchLatestUpdate();
      if (active) setUpdate(next);
    };
    void check();
    const timer = window.setInterval(() => void check(), 5 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (!update || dismissed === update.version) return null;

  const android = isAndroidApp();
  const dismiss = () => {
    setDismissed(update.version);
    try {
      localStorage.setItem(DISMISS_KEY, update.version);
    } catch {
      /* storage unavailable */
    }
  };

  return (
    <aside className="re-update" role="status" aria-live="polite">
      <div className="re-update__head">
        <span className="re-update__mark">PE</span>
        <div>
          <strong>Atualização {update.version}</strong>
          <small>Você está na {APP_VERSION}</small>
        </div>
      </div>
      {update.notes ? <p>{update.notes}</p> : null}
      <div className="re-update__actions">
        {update.apkUrl ? (
          <a className="re-btn re-btn--ghost" href={update.apkUrl} download>
            APK {sizeLabel(update.apkSize)}
          </a>
        ) : null}
        <button type="button" className="re-btn re-btn--primary" onClick={() => { void applyAppUpdate(update); }}>
          {android && update.apkUrl ? "Baixar e instalar" : "Atualizar agora"}
        </button>
        {!update.force ? <button type="button" className="re-update__later" onClick={dismiss}>Depois</button> : null}
      </div>
    </aside>
  );
}
