import type { ContractRole, TransferType } from "@sarpbc/types";
import { deriveTransfers } from "../domain/transfer";
import type { Transfer } from "../domain/transfer";
import type { ContractQueries } from "./ports";
import type { ContractMovementFilter } from "./search-props";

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
    { type, roles, from, to, limit, offset, ...filter }: TransferSearchProps,
    now = new Date(),
  ) {
    const movements = await this.movements(filter, now);

    const transfers = movements.filter(
      (transfer) =>
        (!type || transfer.type === type) &&
        (!roles || roles.includes(transfer.contract.role)) &&
        (!from || transfer.date >= from) &&
        (!to || transfer.date <= to),
    );

    return [transfers.slice(offset, offset + limit), transfers.length] satisfies [
      Transfer[],
      number,
    ];
  }

  private async movements({ teamId, playerId }: ContractMovementFilter, now: Date) {
    if (teamId === undefined || teamId === "") {
      return deriveTransfers(await this.contracts.findMovements({ playerId }), now);
    }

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
