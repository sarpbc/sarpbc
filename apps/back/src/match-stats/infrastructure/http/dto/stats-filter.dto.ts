import {
  RECORD_VENUES,
  STATS_FIRST_YEAR,
  STATS_ROLLING_PERIODS,
  TOURNAMENT_FORMATS,
} from "@sarpbc/types";
import type { StatsFilter } from "@sarpbc/types";
import { z } from "zod";

export const StatsFilterDto = z.object({
  format: z.enum(TOURNAMENT_FORMATS).nullable().default(null),
  period: z
    .union([z.enum(STATS_ROLLING_PERIODS), z.coerce.number().int().min(STATS_FIRST_YEAR).max(9999)])
    .default("all"),
  venue: z.enum(RECORD_VENUES).nullable().default(null),
}) satisfies z.ZodType<StatsFilter>;

export type StatsFilterInput = z.infer<typeof StatsFilterDto>;
