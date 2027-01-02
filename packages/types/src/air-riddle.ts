import type { TeamLogos } from "./team";

export interface AirRiddleAnswer {
  name: string;
  player: {
    slug: string;
    imageUrl: string | null;
    nationality: string | null;
    team: (TeamLogos & { name: string; slug: string }) | null;
  } | null;
}
