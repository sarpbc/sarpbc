import { z } from "zod";
import { StatsPeriodDto } from "./stats-period.dto";

export const PlayerCareerStatsQueryDto = z.object({ period: StatsPeriodDto });

export type PlayerCareerStatsQueryInput = z.infer<typeof PlayerCareerStatsQueryDto>;
