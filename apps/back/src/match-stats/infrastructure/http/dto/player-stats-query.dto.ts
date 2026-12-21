import { OVERALL_STATS_MIN_GAMES, STATS_GROUPINGS } from "@sarpbc/types";
import { z } from "zod";
import { StatsFilterDto } from "./stats-filter.dto";

export const PlayerStatsQueryDto = StatsFilterDto.extend({
  by: z.enum(STATS_GROUPINGS).default("player"),
  minGames: z.coerce.number().int().min(1).max(10_000).default(OVERALL_STATS_MIN_GAMES),
});

export type PlayerStatsQueryInput = z.infer<typeof PlayerStatsQueryDto>;
