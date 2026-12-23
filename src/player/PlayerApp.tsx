import { useEffect, useRef, useState } from "react";
import { GameEngine } from "../engine/pro/GameEngine";
import type { ProjectData } from "../engine/pro/types";

interface PlayerConfig {
  title?: string;
  platform?: string;
  touch?: boolean;
  fullscreen?: boolean;
}

export function PlayerApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [title, setTitle] = useState("Pixel Engine");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("Carregando jogo…");
  const [started, setStarted] = useState(false);
  const [touch, setTouch] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      try {
        const [configResponse, projectResponse] = await Promise.all([
          fetch("./player-config.json", { cache: "no-store" }),
          fetch("./project.json", { cache: "no-store" }),
        ]);
        if (!configResponse.ok || !projectResponse.ok) throw new Error("project.json não encontrado no pacote");
        const config = (await configResponse.json()) as PlayerConfig;
        const project = (await projectResponse.json()) as ProjectData;
        if (!Array.isArray(project.scenes) || !project.scenes.length) throw new Error("Projeto exportado inválido");
        if (cancelled || !canvasRef.current) return;
        setTitle(config.title || project.name || "Pixel Engine");
        setTouch(Boolean(config.touch) || window.matchMedia("(pointer: coarse)").matches);
        setFullscreen(config.fullscreen !== false);
        const engine = new GameEngine(canvasRef.current, {}, project, "exported");
        engineRef.current = engine;
        setStatus("ready");
        setMessage("");
      } catch (error) {
        setStatus("error");
        setMessage((error as Error).message);
      }
    };
    void boot();
    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const enterFullscreen = () => {
    if (!fullscreen) return;
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const restart = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isPlaying()) engine.stop();
    engine.play();
  };

  return (
    <div className={`player${touch ? " player--touch" : ""}`}>
      <canvas ref={canvasRef} className="player__canvas" />
      {status === "loading" ? (
        <div className="player__overlay">
          <div className="player__spinner" />
          <p>{message}</p>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="player__overlay player__overlay--error">
          <h1>Não foi possível abrir o jogo</h1>
          <p>{message}</p>
          <p className="player__hint">Sirva a pasta por HTTP: node servir.mjs</p>
        </div>
      ) : null}
      {status === "ready" && !started ? (
        <div className="player__overlay player__overlay--start">
          <h1>{title}</h1>
          <button
            type="button"
            className="player__play"
            onClick={() => {
              engineRef.current?.play();
              setStarted(true);
              enterFullscreen();
            }}
          >
            Jogar
          </button>
        </div>
      ) : null}
      {status === "ready" ? (
        <div className="player__hud">
          <span className="player__title">{title}</span>
          <span className="player__badge">Pixel Engine</span>
          <div className="player__actions">
            <button type="button" onClick={restart}>Reiniciar</button>
            <button type="button" onClick={() => { restart(); enterFullscreen(); }}>Tela cheia</button>
          </div>
        </div>
      ) : null}
      {status === "ready" && touch ? <TouchControls engine={() => engineRef.current} /> : null}
      {status === "ready" && !touch ? (
        <div className="player__keys">WASD mover · Espaço pular · Shift correr · Mouse olhar</div>
      ) : null}
    </div>
  );
}

function TouchControls({ engine }: { engine: () => GameEngine | null }) {
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const stickId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const active = useRef<{ forward: boolean; back: boolean; left: boolean; right: boolean }>({ forward: false, back: false, left: false, right: false });

  const apply = (x: number, y: number) => {
    const engineInstance = engine();
    if (!engineInstance) return;
    const next = {
      forward: y < -0.3,
      back: y > 0.3,
      left: x < -0.3,
      right: x > 0.3,
    };
    (Object.keys(next) as (keyof typeof next)[]).forEach((key) => {
      if (next[key] === active.current[key]) return;
      const code = key === "forward" ? "KeyW" : key === "back" ? "KeyS" : key === "left" ? "KeyA" : "KeyD";
      engineInstance.setVirtualInput(code, next[key]);
    });
    active.current = next;
  };

  const release = () => {
    apply(0, 0);
    setStick({ x: 0, y: 0 });
  };

  return (
    <div className="player__touch">
      <div
        className="player__stick"
        onPointerDown={(event) => {
          stickId.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (stickId.current !== event.pointerId) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
          const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
          setStick({ x, y });
          apply(x, y);
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span style={{ transform: `translate(${stick.x * 32}px, ${stick.y * 32}px)` }} />
      </div>
      <div
        className="player__look"
        onPointerDown={(event) => {
          lookId.current = event.pointerId;
          lookLast.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (lookId.current !== event.pointerId) return;
          engine()?.lookBy((event.clientX - lookLast.current.x) * 0.35, (event.clientY - lookLast.current.y) * 0.35);
          lookLast.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={() => { lookId.current = null; }}
        onPointerCancel={() => { lookId.current = null; }}
      />
      <button
        type="button"
        className="player__jump"
        onPointerDown={() => engine()?.setVirtualInput("Space", true)}
        onPointerUp={() => engine()?.setVirtualInput("Space", false)}
        onPointerCancel={() => engine()?.setVirtualInput("Space", false)}
      >
        Pular
      </button>
    </div>
  );
}
