import type { RosterProposalStatus } from "@sarpbc/types";
import type { RosterProposal } from "../domain/roster-proposal";

export interface RosterProposalStore {
  findById: (id: string) => Promise<RosterProposal | null>;
  list: (status: RosterProposalStatus, limit: number) => Promise<RosterProposal[]>;
  save: (proposal: RosterProposal) => Promise<void>;
  pendingReferencing: (proposalIds: readonly string[]) => Promise<RosterProposal[]>;
  names: (ids: RosterNameIds) => Promise<Record<string, string>>;
}

export interface RosterNameIds {
  players: string[];
  teams: string[];
  users: string[];
  tournaments: string[];
  matches: string[];
  events: string[];
}

export interface RosterProposalTransaction {
  run: <T>(work: (proposals: RosterProposalStore) => Promise<T>) => Promise<T>;
}
