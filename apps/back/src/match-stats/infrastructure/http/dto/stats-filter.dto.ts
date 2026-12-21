import {
  RECORD_VENUES,
  STATS_FIRST_YEAR,
  STATS_ROLLING_PERIODS,
  TOURNAMENT_FORMATS,
} from "@sarpbc/types";
import type { StatsFilter } from "@sarpbc/types";
import { z } from "zod";

const day = z.iso.date().nullable().default(null);

const teamSlug = z.string().min(1).max(200).nullable().default(null);

export const StatsFilterDto = z.object({
  format: z.enum(TOURNAMENT_FORMATS).nullable().default(null),
  opponent: teamSlug,
  period: z
    .union([z.enum(STATS_ROLLING_PERIODS), z.coerce.number().int().min(STATS_FIRST_YEAR).max(9999)])
    .default("all"),
  since: day,
  team: teamSlug,
  until: day,
  venue: z.enum(RECORD_VENUES).nullable().default(null),
}) satisfies z.ZodType<StatsFilter>;

export type StatsFilterInput = z.infer<typeof StatsFilterDto>;
