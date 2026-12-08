import { useEffect, useState } from "react";
import { HeroScene } from "../art/Scenes";

const SLIDES = [
  {
    title: "Bem-vindo de volta!",
    subtitle: "Continue criando e desenvolvendo seus projetos.",
  },
  {
    title: "Seu próximo mundo começa aqui.",
    subtitle: "Escolha um modelo, monte a cena e dê vida às suas ideias.",
  },
];

export function HeroBanner({ cover, projectName }: { cover?: string; projectName?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % SLIDES.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, []);

  const slide = SLIDES[index];
  const hasScene = Boolean(cover?.startsWith("data:image/"));

  return (
    <section className={`hero${hasScene ? " hero--has-scene" : ""}`} aria-label="Destaque">
      {hasScene ? (
        <>
          <img className="hero__art hero__art--scene" src={cover} alt="" draggable={false} />
          <span className="hero__scene-shade" />
          <span className="hero__scene-tag"><span className="hero__scene-dot" /> Cena real{projectName ? ` · ${projectName}` : ""}</span>
        </>
      ) : (
        <HeroScene className="hero__art" />
      )}
      <div className="hero__content">
        <h1 key={slide.title} className="hero__title">
          {slide.title}
        </h1>
        <p className="hero__subtitle">{slide.subtitle}</p>
        <div className="hero__dots" role="tablist" aria-label="Destaques">
          {SLIDES.map((item, i) => (
            <button
              key={item.title}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={item.title}
              className={`hero__dot${i === index ? " is-active" : ""}`}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
