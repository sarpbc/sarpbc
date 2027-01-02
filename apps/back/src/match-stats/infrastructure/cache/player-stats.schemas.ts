import { z } from "zod";
import type { TournamentPlayerStatsTeam } from "@sarpbc/types";

const counts = z.object({
  assists: z.number(),
  demolitions: z.number(),
  goals: z.number(),
  saves: z.number(),
  shots: z.number(),
});

export const teamLogos = {
  darkModeImageUrl: z.string().nullable(),
  imageUrl: z.string().nullable(),
  logoDarkUrl: z.string().nullable(),
  logoLightUrl: z.string().nullable(),
};

export const statLine = {
  games: z.number(),
  goalParticipation: z.number().nullable(),
  perGame: counts,
  rating: z.number().nullable(),
  shootingPercentage: z.number().nullable(),
  totals: counts,
};

export const statsTeam = z.object({
  ...teamLogos,
  id: z.string().nullable(),
  name: z.string(),
  slug: z.string().nullable(),
}) satisfies z.ZodType<TournamentPlayerStatsTeam>;
