import type { CompetitionDeletionSummary } from "./competition-deletion";
import type { ContractRole } from "./contract";
import type { MatchLineupInput } from "./lineup";
import type { PlayerAwardType } from "./player-award";
import type { PlayerStatus } from "./player";
import type { PrizeEntryPatch, ProposedPrizeEntry } from "./prize";
import type { StreamInput } from "./stream";
import type { TeamAliasInput, TeamLogoVariant } from "./team";

export type TeamMergeCarry = "placement" | "roster" | "prize";

export interface TeamMergeStage {
  tournamentId: string;
  carried: TeamMergeCarry[];
  awards: number;
  matches: number;
}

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
      slug?: string;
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
  | { kind: "set_event_streams"; eventId: string; streams: StreamInput[] }
  | { kind: "set_tournament_streams"; tournamentId: string; streams: StreamInput[] }
  | { kind: "set_match_streams"; matchId: string; streams: StreamInput[] }
  | { kind: "set_match_lineups"; matchId: string; lineups: MatchLineupInput[] }
  | { kind: "set_tournament_roster"; tournamentId: string; teamId: string; playerIds: string[] }
  | { kind: "delete_match"; matchId: string; reason: string }
  | {
      kind: "delete_team";
      teamId: string;
      reason: string;
      mergeIntoTeamId?: string;
      transfer?: TeamMergeTransfer;
    }
  | {
      kind: "delete_tournament";
      tournamentId: string;
      reason: string;
      summary: CompetitionDeletionSummary;
    }
  | {
      kind: "delete_event";
      eventId: string;
      reason: string;
      summary: CompetitionDeletionSummary;
    }
  | {
      kind: "link_pandascore";
      tournamentId: string;
      pandascoreId: number;
      pandascoreName: string;
      confidence: number;
      candidates?: { tournamentId: string; confidence: number }[];
    };

export const ROSTER_PROPOSAL_STATUSES = ["pending", "applied", "rejected"] as const;

export type RosterProposalStatus = (typeof ROSTER_PROPOSAL_STATUSES)[number];

export interface RosterProposal {
  id: string;
  change: RosterChange;
  sourceUrl: string;
  status: RosterProposalStatus;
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
