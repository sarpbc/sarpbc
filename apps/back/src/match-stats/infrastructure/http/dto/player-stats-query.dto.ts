import { STATS_GROUPINGS } from "@sarpbc/types";
import { z } from "zod";
import { StatsPeriodDto } from "./stats-period.dto";

export const PlayerStatsQueryDto = z.object({
  by: z.enum(STATS_GROUPINGS).default("player"),
  period: StatsPeriodDto,
});

export type PlayerStatsQueryInput = z.infer<typeof PlayerStatsQueryDto>;
