import { isStaffContractRole } from "@sarpbc/utils";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import {
  CreateContractInput,
  CreateTeamContractInput,
  SourcedContractInput,
  SourcedContractUpdate,
  UpdateContractInput,
  UpdateTeamContractInput,
} from "./inputs";
import { Contract } from "../domain/contract";
import type { ContractQueries, RosterTransaction, RosterWriteScope, TeamQueries } from "./ports";
import { requireTeam } from "./require-team";

type Owns = (contract: Contract) => boolean;

const ofPlayer =
  (playerId: string): Owns =>
  (contract) =>
    contract.player.id === playerId;

const ofTeam =
  (teamId: string): Owns =>
  (contract) =>
    contract.team.id === teamId;

const dateOrNull = (value: string | null | undefined) =>
  value === undefined || value === null || value === "" ? null : new Date(value);

const requireContract = async ({ contracts }: RosterWriteScope, owns: Owns, contractId: string) => {
  const contract = await contracts.findById(contractId);

  if (!contract || !owns(contract)) {
    throw new NotFoundError(`Contract with id "${contractId}" not found`);
  }

  return contract;
};

const saveInCareer = async ({ players, contracts }: RosterWriteScope, contract: Contract) => {
  const player = await players.findById(contract.player.id);
  contract.assertFitsCareer(
    await contracts.findByPlayer(contract.player.id),
    player?.team?.id ?? null,
  );
  await contracts.save(contract);

  return contract;
};

export class ContractService {
  constructor(
    private readonly contracts: ContractQueries,
    private readonly teams: TeamQueries,
    private readonly transaction: RosterTransaction,
  ) {}

  async getContractsByPlayer(playerId: string) {
    return await this.contracts.findByPlayer(playerId);
  }

  async getStaffContractsByPlayer(playerId: string) {
    const contracts = await this.contracts.findByPlayer(playerId);

    return contracts.filter((contract) => isStaffContractRole(contract.role));
  }

  async getOldTeamsByPlayer(playerId: string) {
    return await this.contracts.findPastContractsByPlayer(playerId);
  }

  async getFormerPlayersByTeam(teamId: string) {
    return await this.contracts.findFormerPlayersByTeam(teamId);
  }

  async getContractsByTeam(teamId: string) {
    if (!(await this.teams.findById(teamId))) {
      throw new NotFoundError(`Team with id "${teamId}" not found`);
    }

    return await this.contracts.findByTeam(teamId);
  }

  async create(playerId: string, dto: CreateContractInput) {
    return await this.add(playerId, dto, null);
  }

  async createForTeam(teamId: string, { playerId, ...dto }: CreateTeamContractInput) {
    return await this.add(playerId, { ...dto, teamId }, null);
  }

  async recordPeriod(playerId: string, { sourceUrl, ...dto }: SourcedContractInput) {
    return await this.add(playerId, dto, sourceUrl);
  }

  async update(playerId: string, contractId: string, dto: UpdateContractInput) {
    return await this.edit(ofPlayer(playerId), contractId, dto, null);
  }

  async updateForTeam(teamId: string, contractId: string, dto: UpdateTeamContractInput) {
    return await this.edit(
      ofTeam(teamId),
      contractId,
      { endDate: dto.endDate ?? undefined, role: dto.role, startDate: dto.startDate },
      null,
    );
  }

  async revisePeriod(
    playerId: string,
    contractId: string,
    { sourceUrl, ...dto }: SourcedContractUpdate,
  ) {
    return await this.edit(ofPlayer(playerId), contractId, dto, sourceUrl);
  }

  async delete(playerId: string, contractId: string) {
    await this.remove(ofPlayer(playerId), contractId);
  }

  async deleteForTeam(teamId: string, contractId: string) {
    await this.remove(ofTeam(teamId), contractId);
  }

  private async add(playerId: string, dto: CreateContractInput, sourceUrl: string | null) {
    return await this.transaction.run(async (scope) => {
      const player = await scope.players.findById(playerId);

      if (!player) {
        throw new NotFoundError(`Player with id "${playerId}" not found`);
      }

      const endDate = dateOrNull(dto.endDate);

      return await saveInCareer(
        scope,
        Object.assign(new Contract(), {
          endDate,
          joinSourceUrl: sourceUrl,
          leaveSourceUrl: endDate ? sourceUrl : null,
          player,
          role: dto.role ?? "active",
          startDate: new Date(dto.startDate),
          team: await requireTeam(scope.teams, dto.teamId),
        }),
      );
    });
  }

  private async edit(
    owns: Owns,
    contractId: string,
    dto: UpdateContractInput,
    sourceUrl: string | null,
  ) {
    return await this.transaction.run(async (scope) => {
      const contract = await requireContract(scope, owns, contractId);

      if (dto.teamId !== undefined && dto.teamId !== "") {
        contract.team = await requireTeam(scope.teams, dto.teamId);
      }

      if (dto.startDate !== undefined) {
        contract.startDate = new Date(dto.startDate);
      }

      if (dto.endDate !== undefined) {
        contract.endDate = dateOrNull(dto.endDate);
      }

      if (dto.role !== undefined) {
        contract.role = dto.role;
      }

      if (sourceUrl !== null && (dto.teamId !== undefined || dto.startDate !== undefined)) {
        contract.joinSourceUrl = sourceUrl;
      }

      if (sourceUrl !== null && dto.endDate !== undefined) {
        contract.leaveSourceUrl = contract.endDate ? sourceUrl : null;
      }

      return await saveInCareer(scope, contract);
    });
  }

  private async remove(owns: Owns, contractId: string) {
    await this.transaction.run(async (scope) => {
      await scope.contracts.delete(await requireContract(scope, owns, contractId));
    });
  }
}
