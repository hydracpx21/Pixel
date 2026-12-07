import type { CoverId } from "../data/projects";
import { ThumbCityDay, ThumbCityNight, ThumbClassroom, ThumbTorii } from "../art/Scenes";

export function ProjectCover({ cover, className }: { cover: CoverId; className?: string }) {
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
