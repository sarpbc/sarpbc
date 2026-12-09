import { STATS_GROUPINGS } from "@sarpbc/types";
import { z } from "zod";
import { StatsFilterDto } from "./stats-filter.dto";

export const PlayerStatsQueryDto = StatsFilterDto.extend({
  by: z.enum(STATS_GROUPINGS).default("player"),
});

export type PlayerStatsQueryInput = z.infer<typeof PlayerStatsQueryDto>;
