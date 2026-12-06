import type { BracketLinkInput, EmptyBracketSize, TournamentFormat } from "@sarpbc/types";
import type { OfficialMatchStream } from "../domain/official-match-stream";

interface ManualTournamentFields {
  eventId?: string;
  slug?: string;
  tier?: string | null;
  leagueId?: string | null;
  beginAt?: string | null;
  endAt?: string | null;
  imageUrl?: string | null;
  format?: TournamentFormat;
  teamIds?: string[];
  playerParticipants?: string[][];
  hasBracket?: boolean;
}

export interface CreateTournamentInput extends ManualTournamentFields {
  name: string;
  source?: "manual" | "startgg";
}

export interface ParticipantRosterInput {
  teamId: string;
  playerIds: string[];
  sourceUrl?: string | null;
}

export interface UpdateTournamentInput extends ManualTournamentFields {
  name?: string;
  rosters?: ParticipantRosterInput[];
  sourceUrl?: string | null;
}

export interface CreateEventInput {
  name: string;
  slug?: string;
  leagueId?: string | null;
}

export interface UpdateEventInput {
  name?: string;
  slug?: string;
  leagueId?: string | null;
  sourceUrl?: string | null;
}

export interface CreateLeagueInput {
  name: string;
  slug?: string | null;
  url?: string | null;
  imageUrl?: string | null;
}

export interface UpdateLeagueInput {
  name?: string;
  slug?: string | null;
  url?: string | null;
  imageUrl?: string | null;
  sourceUrl?: string | null;
}

export interface MatchFields {
  name: string;
  beginAt?: Date;
  endAt?: Date;
  status?: string;
  numberOfGames?: number;
  participantIds: string[];
  results?: { participantId: string | null; score: number }[];
}

export interface ManualMatchInput extends Omit<MatchFields, "participantIds"> {
  /** Participant on each side in side order, null for an empty side: at most two. */
  participantIds: (string | null)[];
  previousMatches?: BracketLinkInput[];
  sourceUrl?: string | null;
}

export interface EmptyBracketInput {
  teams: EmptyBracketSize;
  numberOfGames?: number;
}

export interface SyncedMatchInput extends MatchFields {
  pandascoreId: number;
  /** The participant the provider says won by forfeit, or null when the match was played. */
  forfeitWinnerId: string | null;
  previousMatches?: { type: "winner" | "loser"; matchPandascoreId: number }[];
  officialStreams?: OfficialMatchStream[];
  /** The manual match of the stage this PandaScore match turns out to be, when none has its id yet. */
  claimMatchId?: string;
}

export interface UpdateMatchInput {
  sourceUrl?: string | null;
  name?: string;
  numberOfGames?: number | null;
  beginAt?: Date | null;
  endAt?: Date | null;
  status?: string;
  results?: { participantId: string; score: number }[];
  participantIds?: (string | null)[];
  previousMatches?: BracketLinkInput[];
}

export interface TournamentListOptions {
  limit: number;
  offset?: number;
  pickems?: boolean;
  activeOnly?: boolean;
  redistributableOnly?: boolean;
  /** Keeps the stages whose event or event league name contains this text. */
  name?: string;
}
