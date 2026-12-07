import { STATS_FIRST_YEAR, STATS_ROLLING_PERIODS } from "@sarpbc/types";
import { z } from "zod";

export const StatsPeriodDto = z
  .union([z.enum(STATS_ROLLING_PERIODS), z.coerce.number().int().min(STATS_FIRST_YEAR).max(9999)])
  .default("all");
