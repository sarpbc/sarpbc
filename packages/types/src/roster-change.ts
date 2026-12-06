import type { CompetitionDeletionSummary } from "./competition-deletion";
import type { CircuitScaleTier, CircuitStageFinishInput } from "./circuit";
import type { ContractRole } from "./contract";
import type { MatchLineupInput } from "./lineup";
import type { PlayerAwardType } from "./player-award";
import type { PlayerStatus } from "./player";
import type { PrizeEntryPatch, ProposedPrizeEntry } from "./prize";
import type { SeasonAwardType } from "./season";
import type { StreamInput } from "./stream";
import type { TeamAliasInput, TeamLogoVariant } from "./team";
import type { Viewership } from "./viewership";

/** A participation field the kept team received from the duplicate's participation in a shared stage. */
export type TeamMergeCarry = "placement" | "roster" | "prize";

/** A stage both merged teams played: the duplicate's participation folded into the kept team's. */
export interface TeamMergeStage {
  tournamentId: string;
  carried: TeamMergeCarry[];
  awards: number;
  matches: number;
}

/** What a team merge moved from the duplicate's participations in shared stages. */
export interface TeamMergeTransfer {
  stages: TeamMergeStage[];
}

type CreatedPlayerContract =
  | { teamId: string; effectiveDate: string; contractRole?: ContractRole }
  | { teamId?: undefined; effectiveDate?: undefined; contractRole?: undefined };

export type RosterChange =
  | {
      kind: "add_player_to_team";
      playerId: string;
      teamId: string;
      effectiveDate: string;
      contractRole?: ContractRole;
    }
  | {
      kind: "remove_player_from_team";
      playerId: string;
      teamId: string;
      effectiveDate: string;
      status: Extract<PlayerStatus, "free_agent" | "retired">;
    }
  | ({
      kind: "create_player";
      name: string;
      nationality?: string;
      status: PlayerStatus;
    } & CreatedPlayerContract)
  | {
      kind: "update_player";
      playerId: string;
      name?: string;
      nationality?: string;
      status?: PlayerStatus;
    }
  | { kind: "create_team"; name: string; location?: string; imageUrl?: string }
  | {
      kind: "update_team";
      teamId: string;
      name?: string;
      location?: string;
      imageUrl?: string;
      active?: boolean;
    }
  | {
      kind: "upload_team_logo";
      teamId: string;
      variant: TeamLogoVariant;
      imageUrl: string;
      logoKey: string;
      logoUrl: string;
    }
  | { kind: "add_team_alias"; teamId: string; alias: Omit<TeamAliasInput, "sourceUrl"> }
  | {
      kind: "update_team_alias";
      teamId: string;
      aliasId: string;
      alias: Omit<TeamAliasInput, "sourceUrl">;
    }
  | { kind: "merge_players"; keptId: string; duplicateId: string }
  | {
      kind: "merge_teams";
      keptId: string;
      duplicateId: string;
      /** Recorded when approved. */
      transfer?: TeamMergeTransfer;
    }
  | {
      kind: "create_contract";
      playerId: string;
      teamId: string;
      startDate: string;
      endDate?: string;
      contractRole?: ContractRole;
    }
  | {
      kind: "update_contract";
      contractId: string;
      playerId: string;
      teamId?: string;
      startDate?: string;
      endDate?: string | null;
      contractRole?: ContractRole;
    }
  | { kind: "set_tournament_prizes"; tournamentId: string; prizes: ProposedPrizeEntry[] }
  | {
      kind: "update_tournament_prize";
      tournamentId: string;
      teamId: string;
      patch: PrizeEntryPatch;
    }
  | {
      kind: "award_player";
      tournamentId: string;
      teamId: string;
      playerId: string;
      awardType: PlayerAwardType;
    }
  | {
      kind: "award_season_player";
      seasonId: string;
      playerId: string;
      awardType: SeasonAwardType;
      region?: string;
      presentedBy?: string;
    }
  | { kind: "set_event_streams"; eventId: string; streams: StreamInput[] }
  | { kind: "set_tournament_streams"; tournamentId: string; streams: StreamInput[] }
  | { kind: "set_match_streams"; matchId: string; streams: StreamInput[] }
  | { kind: "set_match_lineups"; matchId: string; lineups: MatchLineupInput[] }
  | { kind: "set_tournament_roster"; tournamentId: string; teamId: string; playerIds: string[] }
  | { kind: "set_event_viewership"; eventId: string; viewership: Viewership }
  | { kind: "set_match_viewership"; matchId: string; viewership: Viewership }
  | {
      kind: "set_circuit_stage_scale";
      circuitId: string;
      tournamentId: string;
      scale: CircuitScaleTier[];
      worldwide?: boolean;
      regionTeamIds?: string[];
      finishes?: CircuitStageFinishInput[];
    }
  | { kind: "delete_match"; matchId: string; reason: string }
  | {
      kind: "delete_team";
      teamId: string;
      reason: string;
      mergeIntoTeamId?: string;
      /** Recorded when approved with `mergeIntoTeamId`. */
      transfer?: TeamMergeTransfer;
    }
  | {
      kind: "delete_tournament";
      tournamentId: string;
      reason: string;
      /** Computed when proposed; approval deletes what exists then. */
      summary: CompetitionDeletionSummary;
    }
  | {
      kind: "delete_event";
      eventId: string;
      reason: string;
      /** Computed when proposed; approval deletes what exists then. */
      summary: CompetitionDeletionSummary;
    }
  | {
      kind: "link_pandascore";
      /** The manual stage the sync found closest to the PandaScore tournament. */
      tournamentId: string;
      pandascoreId: number;
      pandascoreName: string;
      /** Between 0 and 1. */
      confidence: number;
      /** Every manual stage close enough to be proposed, best first. */
      candidates?: { tournamentId: string; confidence: number }[];
    };

export const ROSTER_PROPOSAL_STATUSES = ["pending", "applied", "rejected"] as const;

export type RosterProposalStatus = (typeof ROSTER_PROPOSAL_STATUSES)[number];

export interface RosterProposal {
  id: string;
  change: RosterChange;
  sourceUrl: string;
  status: RosterProposalStatus;
  /** Null when the PandaScore sync proposed it. */
  proposedById: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  entityId: string | null;
  createdAt: string;
}

export interface RosterProposalList {
  proposals: RosterProposal[];
  names: Record<string, string>;
}
