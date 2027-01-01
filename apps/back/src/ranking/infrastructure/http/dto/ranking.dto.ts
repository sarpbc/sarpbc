import { RANKING_REGIONS } from "@sarpbc/types";
import { z } from "zod";

const share = z.int().min(0).max(100);
const months = z.int().min(0).max(60);

export const RankingQueryDto = z.strictObject({ region: z.enum(RANKING_REGIONS).optional() });

export type RankingQuery = z.infer<typeof RankingQueryDto>;

export const RankingSettingsDto = z.strictObject({
  expiryMonths: months,
  firstShare: share,
  fullMonths: months,
  partialRosterShare: share,
  secondShare: share,
  topEightShare: share,
  topFourShare: share,
  topSixteenShare: share,
});

export type RankingSettingsBody = z.infer<typeof RankingSettingsDto>;

export const RankingCategoryDto = z.strictObject({
  name: z.string().trim().min(1).max(80),
  points: z.int().min(0).max(10_000),
});

export type RankingCategoryBody = z.infer<typeof RankingCategoryDto>;

export const RankingEventCategoryDto = z.strictObject({ categoryId: z.uuid().nullable() });

export type RankingEventCategoryBody = z.infer<typeof RankingEventCategoryDto>;
