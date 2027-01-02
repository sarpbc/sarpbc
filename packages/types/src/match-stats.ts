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
  secondsPlayed: number | null;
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
  replay: string;
  gameNumber: number;
  blueParticipantId: string;
}

export interface StatsPlayerLinkInput {
  platform: string;
  platformId: string;
  playerId: string;
  matchId?: string;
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

export interface EventReplayAnalysis {
  replays: number;
  notQueued: number;
  counts: Record<ReplayAnalysisStatus, number>;
  storedFiles: number;
  storedBytes: number;
  failures: ReplayAnalysisFailure[];
}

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
  teams: TournamentPlayerStatsTeam[];
}

export interface PlayerEventStats extends PlayerStatLine {
  event: TournamentEventRef;
  teams: TournamentPlayerStatsTeam[];
  lastPlayedAt: string | null;
}

export interface PlayerCareerStats {
  career: PlayerStatLine;
  events: PlayerEventStats[];
}

export interface TournamentPlayerStatsResponse {
  games: number;
  players: TournamentPlayerStats[];
  unlinkedAccounts: number;
}

export const OVERALL_STATS_MIN_GAMES = 10;

export const STATS_FIRST_YEAR = 2015;

export const STATS_ROLLING_PERIODS = ["all", "last-3-months"] as const;

export type StatsPeriod = (typeof STATS_ROLLING_PERIODS)[number] | number;

export interface StatsFilter {
  period: StatsPeriod;
  since: string | null;
  until: string | null;
  format: TournamentFormat | null;
  venue: RecordVenue | null;
  team: string | null;
  opponent: string | null;
}

export const STATS_ERAS = ["open", "pre-open"] as const;

export type StatsEra = (typeof STATS_ERAS)[number];

export const STATS_GROUPINGS = ["player", "team"] as const;

export type StatsGrouping = (typeof STATS_GROUPINGS)[number];

export const OPEN_ERA_START = "2020-08-01";

export const HEATMAP_COLUMNS = 24;

export const HEATMAP_ROWS = 30;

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

export interface MatchHeatmaps {
  games: { number: number; players: MatchHeatmapPlayer[] }[];
}

export interface PlayerHeatmap {
  games: number;
  heatmap: Heatmap | null;
}
