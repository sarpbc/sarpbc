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
import { assignDefined } from "./assign-defined";
import type {
  DirectorySearchProps,
  RosterTransaction,
  RosterWriteScope,
  TeamCompetitionUsage,
  TeamQueries,
} from "./ports";

const requireTeam = async (teams: Pick<TeamQueries, "findById">, id: string) => {
  const team = await teams.findById(id);

  if (!team) {
    throw new NotFoundError(`Team with id "${id}" not found`);
  }

  return team;
};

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
    return team === null || team.mergedIntoId === null
      ? team
      : await this.teams.findById(team.mergedIntoId);
  }

  async create(dto: CreateTeamInput) {
    return await this.transaction.run(async ({ teams }) => {
      const team = Object.assign(new Team(), {
        darkModeImageUrl: dto.darkModeImageUrl ?? null,
        imageUrl: dto.imageUrl ?? null,
        location: dto.location ?? null,
        name: dto.name,
        slug: dto.slug ?? (toSlug(dto.name) || "team"),
        sourceUrl: parseDataSourceUrl(dto.sourceUrl ?? null),
      });

      assignDefined(team, { source: dto.source });

      if (await teams.findBySlug(team.slug)) {
        throw new ConflictError(`A team with slug "${team.slug}" already exists`);
      }

      await teams.save(team);

      return team;
    });
  }

  async update(id: string, dto: UpdateTeamInput) {
    return await this.transaction.run(async ({ teams }) => {
      const team = await requireTeam(teams, id);

      if (team.mergedIntoId !== null) {
        throw new InvalidInputError(
          `${team.name} was merged into team "${team.mergedIntoId}"; edit that team instead`,
        );
      }

      if (dto.slug !== undefined && dto.slug !== team.slug && (await teams.findBySlug(dto.slug))) {
        throw new ConflictError(`A team with slug "${dto.slug}" already exists`);
      }

      if (dto.active === false && team.players.length > 0) {
        throw new InvalidInputError(
          `Remove the ${team.players.length} current players before marking "${team.name}" inactive`,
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

      assignDefined(team, {
        active: dto.active,
        darkModeImageUrl: dto.darkModeImageUrl,
        imageUrl: dto.imageUrl,
        location: dto.location,
        logoDarkUrl: dto.logoDarkUrl,
        logoLightUrl: dto.logoLightUrl,
        name: dto.name,
        national: dto.national,
        slug: dto.slug,
      });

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
    const team = await requireTeam(teams, id);

    const teamContracts = await contracts.findByTeam(id);

    assertTeamDeletable(team, {
      contracts: teamContracts.length,
      players: team.players.length,
      redirects: await teams.redirectCount(id),
      ...(await this.usage.teamReferences(id)),
    });

    return team;
  }
}
