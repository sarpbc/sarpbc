import type { ContractRole } from "@sarpbc/types";

export interface RosterStint {
  contractId: string;
  role: ContractRole;
  startMs: number;
  /** Null while the contract runs. */
  endMs: number | null;
}

export interface RosterTimelineRow {
  playerId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  current: boolean;
  stints: RosterStint[];
}

export interface TeamRosterTimeline {
  startMs: number;
  endMs: number;
  players: RosterTimelineRow[];
  staff: RosterTimelineRow[];
}
