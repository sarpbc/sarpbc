import type { TeamLogos } from "./team";

/** The player of the day, revealed once the game is won or lost. */
export interface AirRiddleAnswer {
  name: string;
  /** Null when the player no longer exists. */
  player: {
    slug: string;
    imageUrl: string | null;
    nationality: string | null;
    team: (TeamLogos & { name: string; slug: string }) | null;
  } | null;
}
