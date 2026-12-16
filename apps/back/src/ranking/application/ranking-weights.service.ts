import type { RankingCategory, RankingCategoryInput, RankingSettings } from "@sarpbc/types";
import { v4 } from "uuid";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { RankingWeights } from "./ports";

export class RankingWeightsService {
  constructor(private readonly weights: RankingWeights) {}

  async settings() {
    return await this.weights.settings();
  }

  async updateSettings(settings: RankingSettings) {
    if (settings.expiryMonths <= settings.fullMonths) {
      throw new InvalidInputError("A result must expire after the months it counts in full.");
    }

    await this.weights.saveSettings(settings);

    return settings;
  }

  async categories() {
    return await this.weights.categories();
  }

  async createCategory(input: RankingCategoryInput) {
    const id = v4();
    await this.weights.saveCategory(id, input);

    return { id, ...input } satisfies RankingCategory;
  }

  async updateCategory(id: string, input: RankingCategoryInput) {
    await this.requireCategory(id);
    await this.weights.saveCategory(id, input);

    return { id, ...input } satisfies RankingCategory;
  }

  async removeCategory(id: string) {
    if (!(await this.weights.removeCategory(id))) {
      throw new NotFoundError(`Ranking category "${id}" was not found.`);
    }
  }

  async classifyEvent(eventId: string, categoryId: string | null) {
    if (!(await this.weights.eventExists(eventId))) {
      throw new NotFoundError(`Event "${eventId}" was not found.`);
    }

    if (categoryId !== null) {
      await this.requireCategory(categoryId);
    }

    await this.weights.classify(eventId, categoryId);
  }

  private async requireCategory(id: string) {
    if (!(await this.weights.category(id))) {
      throw new NotFoundError(`Ranking category "${id}" was not found.`);
    }
  }
}
