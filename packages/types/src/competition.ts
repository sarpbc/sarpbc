import type { TeamLogos, TeamSummary } from "./team";
import type { Stream } from "./stream";
import type { TournamentEventRef } from "./tournament-event";

export const DATA_SOURCES = ["pandascore", "manual", "startgg"] as const;

export type DataSource = (typeof DATA_SOURCES)[number];

export const TOURNAMENT_FORMATS = ["1v1", "2v2", "3v3"] as const;

export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export type BracketLinkType = "winner" | "loser";

export const BRACKET_SLOTS = [0, 1] as const;

/** Side of a match a bracket link feeds: 0 is the first (top) side, 1 the second. */
export type BracketSlot = (typeof BRACKET_SLOTS)[number];

export interface BracketLinkInput {
  previousMatchId: string;
  type: BracketLinkType;
  /** Omitted: the first side with neither a participant nor another link. */
  slot?: BracketSlot;
}

/** Participant id on each side of a match, null for an empty side. */
export type MatchSides = [string | null, string | null];

/** Empty side fed by an undecided match: the names of the two participants that can still take it. */
export interface PendingMatchSide {
  slot: BracketSlot;
  candidates: [string, string];
}

export const EMPTY_BRACKET_SIZES = [4, 8, 16] as const;

export type EmptyBracketSize = (typeof EMPTY_BRACKET_SIZES)[number];

export interface ParticipantPlayer {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export type ParticipantRef<TTeam> =
  | { id: string; team: TTeam; players?: undefined }
  | { id: string; team: null; players: ParticipantPlayer[] };

export type MatchVodSource = "twitch" | "youtube";

export interface MatchVod {
  game: number;
  url: string;
  language: string;
  source: MatchVodSource;
}

export interface TournamentListItem {
  id: string;
  source: DataSource;
  format: TournamentFormat;
  name: string;
  slug: string;
  event: TournamentEventRef;
  type: string | null;
  prizepool: string | null;
  imageUrl: string | null;
  beginAt: Date | string | null;
  endAt: Date | string | null;
  pickemsEnabled: boolean;
  winnerId: string | null;
  league: { id: string; name: string; imageUrl: string | null } | null;
  participants: ParticipantRef<TeamSummary>[];
}

export interface TournamentMatchListItem {
  id: string;
  publicId: number;
  slug: string;
  status: string | null;
  beginAt: Date | string | null;
  endAt: Date | string | null;
  numberOfGames: number | null;
  participants: ParticipantRef<TeamLogos & { id: string; name: string }>[];
  results: { participant: string; score: number }[];
  forfeitedBy: string | null;
}

export interface TournamentDetailParticipant {
  id: string;
  team: TeamSummary | null;
  players: (ParticipantPlayer & { nationality: string | null })[];
  rosterSourceUrl: string | null;
}

export interface TournamentDetailMatch {
  id: string;
  publicId: number;
  slug: string;
  name: string;
  status: string | null;
  beginAt: Date | string | null;
  endAt: Date | string | null;
  numberOfGames: number | null;
  winnerId: string | null;
  participants: ParticipantRef<TeamSummary>[];
  results: { participant: string; score: number }[];
  forfeitedBy: string | null;
  previousMatches: { previousMatch: string; type: BracketLinkType; slot: BracketSlot }[];
  sides: MatchSides;
  pendingSides: PendingMatchSide[];
  sourceUrl: string | null;
}

export interface TournamentDetail {
  id: string;
  source: DataSource;
  format: TournamentFormat;
  name: string;
  slug: string;
  event: TournamentEventRef;
  tier: string | null;
  type: string | null;
  country: string | null;
  prizepool: string | null;
  imageUrl: string | null;
  beginAt: Date | string | null;
  endAt: Date | string | null;
  pickemsEnabled: boolean;
  hasBracket: boolean;
  league: {
    id: string;
    name: string;
    slug: string | null;
    imageUrl: string | null;
    url: string | null;
  } | null;
  winner: ParticipantRef<TeamSummary> | null;
  participants: TournamentDetailParticipant[];
  matches: TournamentDetailMatch[];
  watchStreams: Stream[];
  /** Public page the stage's format, dates, participants or results were taken from. */
  sourceUrl: string | null;
}

export interface MatchListItem {
  id: string;
  publicId: number;
  slug: string;
  beginAt: string | null;
  participants: ParticipantRef<TeamLogos & { name: string }>[];
  pendingSides: PendingMatchSide[];
  results: { participant: string; score: number }[];
  forfeitedBy: string | null;
  tournament: {
    id: string;
    name: string;
    slug: string;
    event: TournamentEventRef;
    league?: { id: string; name: string };
  };
}

export interface CountedMatchListItem extends MatchListItem {
  commentCount: number;
}

export interface UpcomingMatchesResponse {
  live: CountedMatchListItem[];
  upcoming: CountedMatchListItem[];
  liveTotal: number;
  upcomingTotal: number;
  total: number;
}

export interface MatchResultsResponse {
  results: CountedMatchListItem[];
  total: number;
}

export interface ProfileMatchListItem extends MatchListItem {
  status: string | null;
  endAt: Date | string | null;
}

export type MatchBlockSelector =
  | { kind: "match"; id: string }
  | { kind: "matches"; ids: string[] }
  | { kind: "tournament"; id: string; limit: number }
  | { kind: "team"; id: string; limit: number };

export type MatchBlockState = "upcoming" | "live" | "finished";

export interface MatchBlockItem extends CountedMatchListItem {
  state: MatchBlockState;
  startgg: boolean;
}

export interface MatchBlocksResponse {
  blocks: Record<string, MatchBlockItem[]>;
}
