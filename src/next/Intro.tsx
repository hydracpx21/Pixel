import { useEffect, useRef, useState } from "react";
import "./intro.css";

const STEPS = [
  "Carregando interface",
  "Preparando renderizador WebGL",
  "Lendo projetos locais",
  "Iniciando Pixel Engine",
];

export function Intro({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(6);
  const [ready, setReady] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const timers: number[] = [];
    const start = performance.now();

    const tick = () => {
      if (cancelled) return;
      const elapsed = performance.now() - start;
      const target = Math.min(96, 6 + (elapsed / 1900) * 90);
      setProgress((current) => Math.max(current, target));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    STEPS.forEach((_, index) => {
      timers.push(window.setTimeout(() => setStep(index), index * 480));
    });

    const finish = async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      setProgress(100);
      setStep(STEPS.length - 1);
      setReady(true);
      timers.push(window.setTimeout(() => !cancelled && doneRef.current(), 380));
    };
    timers.push(window.setTimeout(() => void finish(), 1900));

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const skip = () => doneRef.current();
    window.addEventListener("keydown", skip, { once: true });
    return () => window.removeEventListener("keydown", skip);
  }, []);

  return (
    <div className={`re-intro${ready ? " is-ready" : ""}`} role="status" aria-live="polite">
      <div className="re-intro__grid" />
      <div className="re-intro__glow" />
      <div className="re-intro__content">
        <div className="re-intro__mark">PE</div>
        <div className="re-intro__titles">
          <h1>PIXEL ENGINE</h1>
          <p>Editor de mundos 3D e 2D em tempo real</p>
        </div>
        <div className="re-intro__bar">
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="re-intro__meta">
          <span>{STEPS[step]}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <button type="button" className="re-intro__skip" onClick={() => doneRef.current()}>
          Pular intro
        </button>
      </div>
      <div className="re-intro__footer">
        <span>v2.0</span>
        <span>WebGL 2 · Cannon-ES · Planck</span>
      </div>
    </div>
  );
}
