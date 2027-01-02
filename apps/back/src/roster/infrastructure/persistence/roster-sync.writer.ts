import { playerColumns, teamColumns, toPlayer, toTeam } from "./roster.mapper";
import { EntityManager } from "@mikro-orm/postgresql";
import { v4 } from "uuid";
import { Contract } from "./contract.entity";
import { Player } from "./player.entity";
import { Team } from "./team.entity";
import {
  availablePlayerSlug,
  availableTeamSlug,
  findAliasedPandascoreTeam,
  findPandascorePlayer,
  findPandascoreTeam,
  pandascoreTeamIds,
} from "./pandascore-adoption";
import type { UpsertPlayerCommand, UpsertTeamCommand } from "../../application/imports";

export class RosterSyncWriter {
  private readonly teams = new Map<string, Team>();
  private readonly aliasedTeams = new Map<string, string | null>();
  private readonly players = new Map<number, Player>();
  constructor(
    private readonly em: Pick<EntityManager, "find" | "findOne" | "persist" | "getReference">,
  ) {}
  async teamIdsByPandascoreIds(ids: readonly number[]) {
    return await pandascoreTeamIds(this.em, ids);
  }
  async upsertTeam(input: UpsertTeamCommand) {
    const key = input.pandascoreId === undefined ? input.slug : String(input.pandascoreId);

    if (!this.teams.has(key) && !this.aliasedTeams.has(key)) {
      this.aliasedTeams.set(key, await findAliasedPandascoreTeam(this.em, input.pandascoreId));
    }

    const aliasedTeamId = this.aliasedTeams.get(key);

    if (aliasedTeamId !== null && aliasedTeamId !== undefined) {
      return { id: aliasedTeamId };
    }

    const existing =
      this.teams.get(key) ?? (await findPandascoreTeam(this.em, input.pandascoreId, input.slug));

    const row = existing ?? new Team();

    if (!existing) {
      row.id = v4();
      row.slug = await availableTeamSlug(this.em, input.pandascoreId, input.slug);
    }

    this.teams.set(key, row);
    const model = toTeam(row, false);
    model.synchronizeProfile(input);
    Object.assign(row, teamColumns(model));
    this.em.persist(row);

    return { id: row.id };
  }
  async upsertPlayer(input: UpsertPlayerCommand, currentTeamId?: string | null) {
    const existing =
      this.players.get(input.pandascoreId) ??
      (await findPandascorePlayer(this.em, input.pandascoreId, input.slug));

    const row = existing ?? new Player();

    if (!existing) {
      row.id = v4();
      row.slug = await availablePlayerSlug(this.em, input.pandascoreId, input.slug);
    }

    this.players.set(input.pandascoreId, row);
    const model = toPlayer(row);
    model.synchronizeProfile(input);
    Object.assign(row, playerColumns(model));

    if (currentTeamId !== undefined && !(existing && (await this.hasOpenContract(row.id)))) {
      row.team = currentTeamId === null ? null : this.em.getReference(Team, currentTeamId);
    }

    this.em.persist(row);

    return { id: row.id };
  }
  private async hasOpenContract(playerId: string) {
    return (await this.em.findOne(Contract, { endDate: null, player: playerId })) !== null;
  }
}
