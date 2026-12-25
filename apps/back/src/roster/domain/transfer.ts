import type { TransferType, ContractRole } from "@sarpbc/types";
import { Contract } from "./contract";

/** The contract fields a movement is derived from. */
export interface ContractOutline {
  id: string;
  player: { id: string };
  team: { id: string };
  role: ContractRole;
  startDate: Date;
  endDate: Date | null;
  joinSourceUrl: string | null;
  leaveSourceUrl: string | null;
}

export interface Movement<C extends ContractOutline> {
  id: string;
  type: TransferType;
  date: Date;
  contract: C;
  /** The contract the player left on the day a join starts; it folds that departure into the move. */
  previous: C | null;
  sourceUrl: string | null;
}

export type Transfer = Movement<Contract>;

const JOIN_TYPES = {
  active: "arrival",
  analyst: "staff",
  assistant_coach: "staff",
  benched: "benched",
  coach: "staff",
  loaned: "loan",
  manager: "staff",
} as const satisfies Record<ContractRole, TransferType>;

const handover = (contract: ContractOutline, day: Date) => `${contract.player.id}:${day.getTime()}`;

export const deriveTransfers = <C extends ContractOutline>(contracts: C[], until: Date) => {
  const ending = new Map<string, C>();
  const starts = new Set<string>();

  for (const contract of contracts) {
    starts.add(handover(contract, contract.startDate));

    if (contract.endDate) {
      ending.set(handover(contract, contract.endDate), contract);
    }
  }

  const transfers: Movement<C>[] = [];

  for (const contract of contracts) {
    const previous = ending.get(handover(contract, contract.startDate));

    transfers.push({
      contract,
      date: contract.startDate,
      id: `${contract.id}:join`,
      previous: previous && previous.id !== contract.id ? previous : null,
      sourceUrl: contract.joinSourceUrl,
      type: JOIN_TYPES[contract.role],
    });

    if (contract.endDate && !starts.has(handover(contract, contract.endDate))) {
      transfers.push({
        contract,
        date: contract.endDate,
        id: `${contract.id}:leave`,
        previous: null,
        sourceUrl: contract.leaveSourceUrl,
        type: "departure",
      });
    }
  }

  return transfers
    .filter((transfer) => transfer.date <= until)
    .toSorted((a, b) => b.date.getTime() - a.date.getTime() || a.id.localeCompare(b.id));
};
