import type { CoverId } from "../data/projects";
import { ThumbCityDay, ThumbCityNight, ThumbClassroom, ThumbTorii } from "../art/Scenes";

export function ProjectCover({ cover, thumbnail, className }: { cover: CoverId; thumbnail?: string; className?: string }) {
  if (thumbnail?.startsWith("data:image/")) {
    return <img src={thumbnail} alt="" className={className} draggable={false} loading="lazy" />;
  }
  switch (cover) {
    case "cityDay":
      return <ThumbCityDay className={className} />;
    case "torii":
      return <ThumbTorii className={className} />;
    case "classroom":
      return <ThumbClassroom className={className} />;
    case "cityNight":
      return <ThumbCityNight className={className} />;
  }
}
