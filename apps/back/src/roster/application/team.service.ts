import { toSlug } from "@sarpbc/utils";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { parseDataSourceUrl } from "../../common/domain/data-source";
import { recordCorrection } from "../../common/domain/staff-fields";
import type { TeamStaffField } from "../domain/team";
import { CreateTeamInput, UpdateTeamInput } from "./inputs";
import { Team } from "../domain/team";
import { assertTeamDeletable } from "../domain/team-deletion";
import type {
  RosterTransaction,
  RosterWriteScope,
  TeamCompetitionUsage,
  TeamQueries,
} from "./ports";
import type { DirectorySearchProps } from "./search-props";

export class TeamService {
  constructor(
    private readonly teams: TeamQueries,
    private readonly transaction: RosterTransaction,
    private readonly usage: TeamCompetitionUsage,
  ) {}

  async find(options: Partial<DirectorySearchProps>) {
    return await this.teams.search(options);
  }

  async findAndCount(options: Partial<DirectorySearchProps>) {
    return await this.teams.searchAndCount(options);
  }

  async findById(id: string) {
    return await this.resolveMerged(await this.teams.findById(id));
  }

  async findBySlug(slug: string) {
    return await this.resolveMerged(await this.teams.findBySlug(slug));
  }

  private async resolveMerged(team: Team | null) {
    return team?.mergedIntoId !== null &&
      team?.mergedIntoId !== undefined &&
      team.mergedIntoId !== ""
      ? await this.teams.findById(team.mergedIntoId)
      : team;
  }

  async create(dto: CreateTeamInput) {
    return await this.transaction.run(async ({ teams }) => {
      const team = new Team();
      team.name = dto.name;
      team.location = dto.location ?? null;
      team.imageUrl = dto.imageUrl ?? null;
      team.darkModeImageUrl = dto.darkModeImageUrl ?? null;
      team.slug = dto.slug ?? (toSlug(dto.name) || "team");
      team.sourceUrl = parseDataSourceUrl(dto.sourceUrl ?? null);

      if (dto.source !== undefined) {
        team.source = dto.source;
      }

      if (await teams.findBySlug(team.slug)) {
        throw new ConflictError(`A team with slug "${team.slug}" already exists`);
      }

      await teams.save(team);

      return team;
    });
  }

  async update(id: string, dto: UpdateTeamInput) {
    return await this.transaction.run(async ({ teams }) => {
      const team = await teams.findById(id);

      if (!team) {
        throw new NotFoundError(`Team with id "${id}" not found`);
      }

      if (team.mergedIntoId !== null && team.mergedIntoId !== "") {
        throw new InvalidInputError(
          `${team.name} was merged into team "${team.mergedIntoId}"; edit that team instead`,
        );
      }

      if (team.pandascoreId !== null) {
        recordCorrection<TeamStaffField>(
          team,
          [
            ["name", team.name, dto.name],
            ["location", team.location, dto.location],
          ],
          dto.sourceUrl,
        );
      }

      if (dto.name !== undefined) {
        team.name = dto.name;
      }

      if (dto.location !== undefined) {
        team.location = dto.location;
      }

      if (dto.imageUrl !== undefined) {
        team.imageUrl = dto.imageUrl;
      }

      if (dto.darkModeImageUrl !== undefined) {
        team.darkModeImageUrl = dto.darkModeImageUrl;
      }

      if (dto.logoLightUrl !== undefined) {
        team.logoLightUrl = dto.logoLightUrl;
      }

      if (dto.logoDarkUrl !== undefined) {
        team.logoDarkUrl = dto.logoDarkUrl;
      }

      if (dto.slug !== undefined) {
        team.slug = dto.slug;
      }

      if (dto.active === false && team.players.length > 0) {
        throw new InvalidInputError(
          `Remove the ${team.players.length} current players before marking "${team.name}" inactive`,
        );
      }

      if (dto.active !== undefined) {
        team.active = dto.active;
      }

      if (dto.national !== undefined) {
        team.national = dto.national;
      }

      if (dto.sourceUrl !== undefined) {
        team.sourceUrl = parseDataSourceUrl(dto.sourceUrl);
      }

      await teams.save(team);

      return team;
    });
  }

  async requireDeletable(id: string) {
    await this.transaction.run(async (scope) => await this.deletable(scope, id));
  }

  async delete(id: string) {
    await this.transaction.run(async (scope) => {
      await scope.teams.delete(await this.deletable(scope, id));
    });
  }

  private async deletable({ teams, contracts }: RosterWriteScope, id: string) {
    const team = await teams.findById(id);

    if (!team) {
      throw new NotFoundError(`Team with id "${id}" not found`);
    }

    const teamContracts = await contracts.findByTeam(id);
    const references = await this.usage.teamReferences(id);

    assertTeamDeletable(team, {
      contracts: teamContracts.length,
      players: team.players.length,
      redirects: await teams.redirectCount(id),
      ...references,
    });

    return team;
  }
}
