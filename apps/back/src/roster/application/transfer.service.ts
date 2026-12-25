import type { ContractRole, TransferType } from "@sarpbc/types";
import { deriveTransfers } from "../domain/transfer";
import type { ContractOutline, Movement, Transfer } from "../domain/transfer";
import type { ContractMovementFilter, ContractQueries } from "./ports";

export interface TransferSearchProps extends ContractMovementFilter {
  type?: TransferType;
  roles?: readonly ContractRole[];
  from?: Date;
  to?: Date;
  limit: number;
  offset: number;
}

export class TransferService {
  constructor(private readonly contracts: ContractQueries) {}

  async findAndCount(
    { type, roles, from, to, limit, offset, teamId, playerId }: TransferSearchProps,
    now = new Date(),
  ) {
    const wanted = <C extends ContractOutline>(movements: Movement<C>[]) =>
      movements.filter(
        (transfer) =>
          (!type || transfer.type === type) &&
          (!roles || roles.includes(transfer.contract.role)) &&
          (!from || transfer.date >= from) &&
          (!to || transfer.date <= to),
      );

    if (teamId === undefined || teamId === "") {
      const movements = wanted(deriveTransfers(await this.contracts.findOutlines(playerId), now));

      return [
        await this.withContracts(movements.slice(offset, offset + limit)),
        movements.length,
      ] satisfies [Transfer[], number];
    }

    const transfers = wanted(await this.ofTeam(teamId, playerId, now));

    return [transfers.slice(offset, offset + limit), transfers.length] satisfies [
      Transfer[],
      number,
    ];
  }

  private async withContracts(movements: Movement<ContractOutline>[]) {
    const ids = new Set(
      movements.flatMap(({ contract, previous }) =>
        previous ? [contract.id, previous.id] : [contract.id],
      ),
    );

    const loaded = await this.contracts.findByIds([...ids]);
    const contracts = new Map(loaded.map((contract) => [contract.id, contract]));

    return movements.flatMap((movement) => {
      const contract = contracts.get(movement.contract.id);

      return contract
        ? [
            {
              ...movement,
              contract,
              previous: movement.previous ? (contracts.get(movement.previous.id) ?? null) : null,
            },
          ]
        : [];
    }) satisfies Transfer[];
  }

  private async ofTeam(teamId: string, playerId: string | undefined, now: Date) {
    const roster = await this.contracts.findMovements({ playerId, teamId });
    const playerIds = [...new Set(roster.map((contract) => contract.player.id))];

    if (playerIds.length === 0) {
      return [];
    }

    const careers = await this.contracts.findMovements({ playerIds });

    return deriveTransfers(careers, now).filter(
      ({ contract, previous }) => contract.team.id === teamId || previous?.team.id === teamId,
    );
  }

  async onDay(month: number, day: number, now = new Date()) {
    const contracts = await this.contracts.findMovementsOnDay(month, day);

    return deriveTransfers(contracts, now).filter(
      ({ date }) => date.getUTCMonth() + 1 === month && date.getUTCDate() === day,
    );
  }
}
