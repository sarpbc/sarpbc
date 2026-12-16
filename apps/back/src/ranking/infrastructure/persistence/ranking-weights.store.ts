import type { EntityManager } from "@mikro-orm/postgresql";
import type { RankingCategory, RankingCategoryInput, RankingSettings } from "@sarpbc/types";
import { v4 } from "uuid";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import { isUniqueViolation } from "../../../common/infrastructure/persistence/constraint-violation";
import { TournamentEvent } from "../../../tournament/infrastructure/competition-persistence";
import type { RankingWeights } from "../../application/ports";
import { RankingCategoryRow } from "./ranking-category.entity";
import { RankingEventRow } from "./ranking-event.entity";
import { RANKING_SETTINGS_ID, RankingSettingsRow } from "./ranking-settings.entity";

const toCategory = ({ id, name, points }: RankingCategoryRow) =>
  ({ id, name, points }) satisfies RankingCategory;

export class RankingWeightsStore implements RankingWeights {
  constructor(private readonly em: EntityManager) {}

  async settings() {
    const settings = await this.em.findOneOrFail(RankingSettingsRow, { id: RANKING_SETTINGS_ID });

    return {
      expiryMonths: settings.expiryMonths,
      firstShare: settings.firstShare,
      fullMonths: settings.fullMonths,
      partialRosterShare: settings.partialRosterShare,
      secondShare: settings.secondShare,
      topEightShare: settings.topEightShare,
      topFourShare: settings.topFourShare,
      topSixteenShare: settings.topSixteenShare,
    } satisfies RankingSettings;
  }

  async saveSettings(settings: RankingSettings) {
    await this.em.nativeUpdate(RankingSettingsRow, { id: RANKING_SETTINGS_ID }, settings);
  }

  async categories() {
    const rows = await this.em.find(
      RankingCategoryRow,
      {},
      { orderBy: [{ points: "DESC" }, { name: "ASC" }] },
    );

    return rows.map(toCategory);
  }

  async category(id: string) {
    const row = await this.em.findOne(RankingCategoryRow, { id });

    return row ? toCategory(row) : null;
  }

  async saveCategory(id: string, input: RankingCategoryInput) {
    try {
      await this.em.upsert(RankingCategoryRow, { id, ...input });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError(`A ranking category named "${input.name}" already exists.`);
      }

      throw error;
    }
  }

  async removeCategory(id: string) {
    return (await this.em.nativeDelete(RankingCategoryRow, { id })) > 0;
  }

  async eventExists(id: string) {
    return (await this.em.count(TournamentEvent, { id })) > 0;
  }

  async classify(eventId: string, categoryId: string | null) {
    if (categoryId === null) {
      await this.em.nativeDelete(RankingEventRow, { event: eventId });

      return;
    }

    await this.em.upsert(
      RankingEventRow,
      { category: categoryId, event: eventId, id: v4() },
      {
        onConflictAction: "merge",
        onConflictFields: ["event"],
        onConflictMergeFields: ["category"],
      },
    );
  }
}
