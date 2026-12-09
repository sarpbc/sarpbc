import { z } from "zod";

export const setStatsGroupFields = {
  group: z.string().trim().min(1).max(300).nullable(),
};

export const SetStatsGroupDto = z.strictObject(setStatsGroupFields);

export type SetStatsGroupInput = z.infer<typeof SetStatsGroupDto>;
