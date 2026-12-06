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

/** A stage PandaScore had already imported, folded into the manual stage it duplicated. */
export interface MergedDuplicate {
  stageId: string;
  eventId: string;
  removedEvent: boolean;
  /** Its matches that are manual matches, whose attachments moved onto them. */
  pairedMatches: number;
  /** Its matches without a manual counterpart, moved into the manual stage. */
  movedMatches: number;
  attachments: MovedAttachments;
}

/** A PandaScore tournament left unimported because staff must confirm which manual stage it is. */
export interface ProposedLink {
  pandascoreId: number;
  tournamentId: string;
  confidence: number;
  /** False when a proposal was already pending. */
  created: boolean;
}

export type TournamentImport =
  | {
      kind: "imported";
      tournament: Tournament;
      /** Manual matches PandaScore matches were linked to. */
      claimedMatches: number;
      createdMatches: number;
      merged: MergedDuplicate | null;
    }
  | { kind: "proposed"; link: ProposedLink };
