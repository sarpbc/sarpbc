import type { TournamentFormat } from "./competition";
import type { RecordVenue } from "./records";
import type { TeamLogos } from "./team";
import type { TournamentEventRef } from "./tournament-event";

export interface MatchGamePlayerStats {
  name: string;
  player: { id: string; name: string; nationality: string | null; slug: string } | null;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demolitions: number;
  /** Rated play time, the weight of `rating` when averaging games; null while the game is unrated. */
  secondsPlayed: number | null;
  /** Unrounded rating of this game, 1 being an average player; null until its Ballchasing stats are stored. */
  rating: number | null;
}

export interface MatchGameTeamStats {
  participantId: string;
  goals: number;
  players: MatchGamePlayerStats[];
}

export interface MatchGameStats {
  number: number;
  ballchasingIds: string[];
  playedAt: string | null;
  teams: MatchGameTeamStats[];
}

export interface StatsPlayerAccount {
  platform: string;
  platformId: string;
  /** In-game name of the most recent game. */
  name: string;
  team: { participantId: string; name: string };
  games: number;
  player: { id: string; name: string } | null;
}

export interface StatsRoster {
  participantId: string;
  teamName: string;
  players: { id: string; name: string }[];
}

export interface StatsPlayerAccounts {
  players: StatsPlayerAccount[];
  rosters: StatsRoster[];
}

export interface StatsGameReplay {
  ballchasingId: string;
  playedAt: string | null;
  blueGoals: number;
  orangeGoals: number;
}

export interface TournamentStatsGame {
  matchId: string;
  number: number;
  playedAt: string | null;
  blueParticipantId: string;
  orangeParticipantId: string;
  blueGoals: number;
  orangeGoals: number;
  replays: StatsGameReplay[];
}

export interface AppendReplayInput {
  replay: string;
  blueParticipantId: string;
}

export interface AttachReplayInput {
  matchId: string;
  /** Ballchasing replay link or id. */
  replay: string;
  gameNumber: number;
  blueParticipantId: string;
}

export interface StatsPlayerLinkInput {
  platform: string;
  platformId: string;
  playerId: string;
  /** Links the account in this match only, keeping its link everywhere else. */
  matchId?: string;
  /** With `matchId`, links the account in this game of the match only. */
  gameNumber?: number;
}

export interface StatsPlayerLinkResult {
  link: StatsPlayerLinkInput;
  linkedRows: number;
}

export type StatsImportStatus = "pending" | "running" | "completed" | "failed";

export type StatsImportUnmatchedReason =
  | "excluded_by_staff"
  | "duplicate_replay"
  | "missing_date"
  | "unknown_teams"
  | "outside_match_window"
  | "ambiguous_match"
  | "match_not_finished"
  | "match_has_other_stats"
  | "incomplete_series"
  | "inconsistent_series";

export type StatsImportFailedReason =
  | "fetch_failed"
  | "replay_not_ready"
  | "score_mismatch"
  | "player_mismatch"
  | "save_failed";

interface StatsImportItemBase {
  replayId: string;
  title: string;
  playedAt: string | null;
}

export type StatsImportItem =
  | (StatsImportItemBase & {
      status: "imported" | "already_imported";
      matchId: string;
      gameNumber: number;
    })
  | (StatsImportItemBase & {
      status: "unmatched";
      matchId: string | null;
      /** Known when the replay was placed on a match. */
      blueParticipantId: string | null;
      reason: StatsImportUnmatchedReason;
    })
  | (StatsImportItemBase & {
      status: "failed";
      matchId: string;
      gameNumber: number;
      blueParticipantId: string;
      reason: StatsImportFailedReason;
    });

export interface StatsImport {
  id: string;
  eventId: string;
  groupId: string;
  status: StatsImportStatus;
  total: number | null;
  processed: number;
  items: StatsImportItem[];
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export type ReplayAnalysisStatus = "queued" | "running" | "done" | "failed";

export interface ReplayAnalysisFailure {
  ballchasingId: string;
  matchId: string;
  gameNumber: number;
  error: string;
}

/** The replay worker's progress over an event's stored replays. */
export interface EventReplayAnalysis {
  replays: number;
  /** Stored replays without an analysis job, such as games imported before the worker existed. */
  notQueued: number;
  counts: Record<ReplayAnalysisStatus, number>;
  storedFiles: number;
  storedBytes: number;
  /** The most recent failures, newest first. */
  failures: ReplayAnalysisFailure[];
}

/** An event's Ballchasing group, synced after each match, and its latest imports, newest first. */
export interface EventStatsSync {
  groupId: string | null;
  imports: StatsImport[];
}

export interface PlayerStatCounts {
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demolitions: number;
}

export interface TournamentPlayerStatsTeam extends TeamLogos {
  id: string | null;
  name: string;
  slug: string | null;
}

export interface PlayerStatsCurrentTeam extends TeamLogos {
  name: string;
  slug: string;
}

export interface PlayerStatLine {
  games: number;
  totals: PlayerStatCounts;
  perGame: PlayerStatCounts;
  shootingPercentage: number | null;
  goalParticipation: number | null;
  /** Unrounded; 1 is an average player, whatever the games compared; null without rated play. */
  rating: number | null;
}

export interface TournamentPlayerStats extends PlayerStatLine {
  player: {
    id: string;
    name: string;
    slug: string;
    nationality: string | null;
    currentTeam: PlayerStatsCurrentTeam | null;
  };
  /** Most recently played for first. */
  teams: TournamentPlayerStatsTeam[];
}

export interface PlayerEventStats extends PlayerStatLine {
  event: TournamentEventRef;
  /** Most recently played for first. */
  teams: TournamentPlayerStatsTeam[];
  lastPlayedAt: string | null;
}

/** A player's game stats over every redistributable tournament. */
export interface PlayerCareerStats {
  career: PlayerStatLine;
  /** Most recently played first. */
  events: PlayerEventStats[];
}

export interface TournamentPlayerStatsResponse {
  games: number;
  players: TournamentPlayerStats[];
  unlinkedAccounts: number;
}

/** The games a player needs, by default, to enter the leaderboard, and for their stats page to be indexed. */
export const OVERALL_STATS_MIN_GAMES = 10;

/** Rocket League came out in July 2015. */
export const STATS_FIRST_YEAR = 2015;

export const STATS_ROLLING_PERIODS = ["all", "last-3-months"] as const;

/** Every game, the last three months, or one calendar year (UTC). */
export type StatsPeriod = (typeof STATS_ROLLING_PERIODS)[number] | number;

/** The games a leaderboard or a career counts; a null field counts every one. */
export interface StatsFilter {
  period: StatsPeriod;
  /** First day counted (YYYY-MM-DD, UTC). With `since` or `until`, `period` is ignored. */
  since: string | null;
  /** Last day counted (YYYY-MM-DD, UTC). */
  until: string | null;
  format: TournamentFormat | null;
  venue: RecordVenue | null;
  /** Slug of the team the player played for. */
  team: string | null;
  /** Slug of the team the player played against. */
  opponent: string | null;
}

export const STATS_ERAS = ["open", "pre-open"] as const;

export type StatsEra = (typeof STATS_ERAS)[number];

/** Whether a leaderboard row sums a player over every team or over one team only. */
export const STATS_GROUPINGS = ["player", "team"] as const;

export type StatsGrouping = (typeof STATS_GROUPINGS)[number];

/** First day of RLCS X, the first season whose qualifiers were open to every team. */
export const OPEN_ERA_START = "2020-08-01";

export const HEATMAP_COLUMNS = 24;

export const HEATMAP_ROWS = 30;

/**
 * Live-play time per pitch cell, in tenths of a second, row-major from the top-left corner. A
 * player's own heatmap is seen from their own goal: their goal is at the bottom, their left on
 * the left.
 */
export interface Heatmap {
  seconds: number;
  cells: number[];
}

export interface MatchHeatmapPlayer {
  name: string;
  player: { id: string; name: string; slug: string } | null;
  side: "blue" | "orange";
  heatmap: Heatmap;
}

/** The analysed players of each game of a match, each heatmap seen from that player's own goal. */
export interface MatchHeatmaps {
  games: { number: number; players: MatchHeatmapPlayer[] }[];
}

/** A player's heatmap over the analysed games of a scope, or null without any. */
export interface PlayerHeatmap {
  games: number;
  heatmap: Heatmap | null;
}
