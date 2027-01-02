import type { Tournament } from "../../domain/tournament";
import type { MovedAttachments } from "../ports";

export interface Applied {
  stageIds: string[];
  matches: string[];
}

export interface AppliedTournament {
  tournament: Tournament;
  stageIds: string[];
}

export interface MergedDuplicate {
  stageId: string;
  eventId: string;
  removedEvent: boolean;
  pairedMatches: number;
  movedMatches: number;
  attachments: MovedAttachments;
}

export interface ProposedLink {
  pandascoreId: number;
  tournamentId: string;
  confidence: number;
  created: boolean;
}

export type TournamentImport =
  | {
      kind: "imported";
      tournament: Tournament;
      claimedMatches: number;
      createdMatches: number;
      merged: MergedDuplicate | null;
    }
  | { kind: "proposed"; link: ProposedLink };
