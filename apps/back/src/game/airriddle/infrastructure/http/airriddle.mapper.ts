import type { AirRiddleAnswer } from "@sarpbc/types";
import type { RiddlePlayer } from "../../application/ports";

export const mapAirRiddleAnswer = ({
  name,
  player,
}: {
  name: string;
  player: RiddlePlayer | null;
}) =>
  ({
    name,
    player: player && {
      imageUrl: player.imageUrl,
      nationality: player.nationality,
      slug: player.slug,
      team: player.team && {
        darkModeImageUrl: player.team.darkModeImageUrl,
        imageUrl: player.team.imageUrl,
        logoDarkUrl: player.team.logoDarkUrl,
        logoLightUrl: player.team.logoLightUrl,
        name: player.team.name,
        slug: player.team.slug,
      },
    },
  }) satisfies AirRiddleAnswer;
