import { defineEntity, p } from "@mikro-orm/core";
import { TournamentEvent } from "../../../tournament/infrastructure/competition-persistence";
import { RankingCategoryRow } from "./ranking-category.entity";
import { RankingEventRow } from "./ranking-event.entity";
import { RankingSettingsRow } from "./ranking-settings.entity";

export const RankingSettingsSchema = defineEntity({
  class: RankingSettingsRow,
  properties: {
    expiryMonths: p.smallint(),
    firstShare: p.smallint(),
    fullMonths: p.smallint(),
    id: p.smallint().primary().autoincrement(false),
    partialRosterShare: p.smallint(),
    secondShare: p.smallint(),
    topEightShare: p.smallint(),
    topFourShare: p.smallint(),
    topSixteenShare: p.smallint(),
  },
  tableName: "ranking_settings",
});

export const RankingCategorySchema = defineEntity({
  class: RankingCategoryRow,
  properties: {
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    name: p.text(),
    points: p.integer(),
  },
  tableName: "ranking_category",
  uniques: [{ properties: ["name"] }],
});

export const RankingEventSchema = defineEntity({
  class: RankingEventRow,
  indexes: [{ properties: ["category"] }],
  properties: {
    category: p.manyToOne(RankingCategoryRow).deleteRule("cascade"),
    event: p.manyToOne(TournamentEvent).deleteRule("cascade"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
  },
  tableName: "ranking_event",
  uniques: [{ properties: ["event"] }],
});
