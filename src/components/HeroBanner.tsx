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

export function HeroBanner() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % SLIDES.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, []);

  const slide = SLIDES[index];

  return (
    <section className="hero" aria-label="Destaque">
      <HeroScene className="hero__art" />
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
