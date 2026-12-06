import type {
  PlayerSeasonAward,
  SeasonAward,
  SeasonAwardInput,
  SeasonDetail,
  SeasonInput,
  SeasonSummary,
} from "@sarpbc/types";
import { SEASON_NAME_MAX_LENGTH } from "@sarpbc/utils";
import { v4 } from "uuid";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { EMPTY_SEASON_FORMAT, parseSeasonFormat, parseSeasonSlug } from "../domain/season-archive";
import {
  SEASON_AWARD_LABELS,
  parseSeasonAward,
  parseSeasonAwardSource,
} from "../domain/season-award";
import type { SeasonRecord, SeasonStore } from "./ports";

export class SeasonService {
  constructor(private readonly store: SeasonStore) {}

  async list() {
    return (await this.store.list()) satisfies SeasonSummary[];
  }

  async detail(id: string) {
    const season = await this.require(id);

    return {
      ...season,
      awards: await this.store.awards(season.id),
      participants: await this.store.participants(season.id),
    } satisfies SeasonDetail;
  }

  async create(input: SeasonInput) {
    if (
      input.winnerTeamId !== null &&
      input.winnerTeamId !== undefined &&
      input.winnerTeamId !== ""
    ) {
      throw new InvalidInputError("Add the winning team as a participant before naming it.");
    }

    const id = v4();

    await this.store.save({
      format: input.format ? parseSeasonFormat(input.format) : EMPTY_SEASON_FORMAT,
      id,
      name: await this.freeName(input.name, id),
      slug: await this.freeSlug(input.slug ?? null, id),
      winnerTeamId: null,
    });

    return (await this.detail(id)) satisfies SeasonDetail;
  }

  async update(id: string, input: SeasonInput) {
    const current = await this.require(id);
    const format = input.format ? parseSeasonFormat(input.format) : current.format;
    const name = await this.freeName(input.name, id);
    const slug = input.slug === undefined ? current.slug : await this.freeSlug(input.slug, id);
    const { winnerTeamId } = input;

    if (
      winnerTeamId !== undefined &&
      winnerTeamId !== null &&
      !(await this.store.participantTaken(id, winnerTeamId))
    ) {
      throw new InvalidInputError("The winner must be one of the season's participants.");
    }

    await this.store.save({
      ...current,
      format,
      name,
      slug,
      winnerTeamId: winnerTeamId === undefined ? current.winnerTeamId : winnerTeamId,
    } satisfies SeasonRecord);

    return (await this.detail(id)) satisfies SeasonDetail;
  }

  async remove(id: string) {
    if (!(await this.store.remove(id))) {
      throw new NotFoundError("Season not found");
    }
  }

  async awardsOfPlayer(playerId: string) {
    return (await this.store.awardsOfPlayer(playerId)) satisfies PlayerSeasonAward[];
  }

  async requireAward(seasonId: string, input: SeasonAwardInput) {
    const season = await this.require(seasonId);
    const award = parseSeasonAward(input);
    const player = await this.store.player(input.playerId);

    if (!player) {
      throw new NotFoundError(`Player with id "${input.playerId}" not found`);
    }

    if (player.mergedIntoId !== null) {
      throw new InvalidInputError(
        `Player "${player.id}" was merged into "${player.mergedIntoId}"; use that id`,
      );
    }

    if (await this.store.awardTaken(season.id, award)) {
      throw new ConflictError(
        `${season.name} already has a ${SEASON_AWARD_LABELS[award.awardType]}${
          award.region === null ? "" : ` for ${award.region}`
        }. Remove the current award before assigning another player.`,
      );
    }

    return award;
  }

  async addAward(seasonId: string, input: SeasonAwardInput) {
    const award = await this.requireAward(seasonId, input);

    return (await this.store.saveAward(seasonId, input.playerId, award)) satisfies SeasonAward;
  }

  async setAwardSource(awardId: string, sourceUrl: string) {
    const award = await this.store.setAwardSource(awardId, parseSeasonAwardSource(sourceUrl));

    if (!award) {
      throw new NotFoundError(`Award with id "${awardId}" not found`);
    }

    return award satisfies SeasonAward;
  }

  async removeAward(seasonId: string, awardId: string) {
    if (!(await this.store.removeAward(seasonId, awardId))) {
      throw new NotFoundError(`Award with id "${awardId}" was not found for season "${seasonId}"`);
    }
  }

  private async require(id: string) {
    const season = await this.store.find(id);

    if (!season) {
      throw new NotFoundError("Season not found");
    }

    return season;
  }

  private async freeName(raw: string, exceptId: string) {
    const name = raw.trim();

    if (!name || name.length > SEASON_NAME_MAX_LENGTH) {
      throw new InvalidInputError(
        `A season name has between 1 and ${SEASON_NAME_MAX_LENGTH} characters.`,
      );
    }

    if (await this.store.nameTaken(name, exceptId)) {
      throw new ConflictError(`A season named "${name}" already exists.`);
    }

    return name;
  }

  private async freeSlug(raw: string | null, exceptId: string) {
    const slug = parseSeasonSlug(raw);

    if (slug !== null && (await this.store.slugTaken(slug, exceptId))) {
      throw new ConflictError(`A season with the slug "${slug}" already exists.`);
    }

    return slug;
  }
}
