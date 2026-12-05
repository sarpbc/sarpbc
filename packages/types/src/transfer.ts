import type { ContractRole } from "./contract";
import type { TeamLogos } from "./team";

export type TransferType = "arrival" | "departure" | "benched" | "loan" | "staff";

/** One end of a move: the team and the player's role there. */
export interface TransferSide {
  team: TeamLogos & { id: string; name: string; slug: string };
  role: ContractRole;
}

export interface Transfer {
  id: string;
  type: TransferType;
  date: string;
  sourceUrl: string | null;
  player: {
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
    nationality: string | null;
  };
  /** Null when the player had no team before. */
  from: TransferSide | null;
  /** Null when the player leaves without a new team. */
  to: TransferSide | null;
}
