import type { TransferType, ContractRole } from "@sarpbc/types";
import { Contract } from "./contract";

export interface Transfer {
  id: string;
  type: TransferType;
  date: Date;
  contract: Contract;
  /** The contract the player left on the day a join starts; it folds that departure into the move. */
  previous: Contract | null;
  sourceUrl: string | null;
}

const joinType = (role: ContractRole) => {
  switch (role) {
    case "active": {
      return "arrival" satisfies TransferType;
    }

    case "benched": {
      return "benched" satisfies TransferType;
    }

    case "loaned": {
      return "loan" satisfies TransferType;
    }

    case "coach":
    case "assistant_coach":
    case "analyst":
    case "manager": {
      return "staff" satisfies TransferType;
    }

    default: {
      const unreachable: never = role;

      return unreachable satisfies TransferType;
    }
  }
};

const handover = (contract: Contract, day: Date) => `${contract.player.id}:${day.getTime()}`;

export const deriveTransfers = (contracts: Contract[], until: Date) => {
  const ending = new Map<string, Contract>();
  const starts = new Set<string>();

  for (const contract of contracts) {
    starts.add(handover(contract, contract.startDate));

    if (contract.endDate) {
      ending.set(handover(contract, contract.endDate), contract);
    }
  }

  const transfers: Transfer[] = [];

  for (const contract of contracts) {
    const previous = ending.get(handover(contract, contract.startDate));

    transfers.push({
      contract,
      date: contract.startDate,
      id: `${contract.id}:join`,
      previous: previous && previous.id !== contract.id ? previous : null,
      sourceUrl: contract.joinSourceUrl,
      type: joinType(contract.role),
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
