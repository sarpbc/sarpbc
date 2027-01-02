import type {
  EventReplayAnalysis,
  MatchGameStats,
  StatsPlayerAccount,
  StatsRoster,
  TournamentStatsGame,
} from "@sarpbc/types";
import type {
  AnalysedIdentity,
  AnalysisFailureOutcome,
  StoredIdentity,
} from "../domain/replay-analysis";
import type { StatsSelection } from "../domain/stats-period";
import type { HeatmapPart, HeatmapScope } from "../domain/heatmap";
import type { PlayerEventTally, PlayerStatsSummary, StatsScope } from "../domain/player-stats";
import type { CandidateMatch, GameLocation, ReplaySummary, Side } from "../domain/replay-matching";
import type { StatsImport } from "../domain/stats-import";

export interface BallchasingSource {
  groupReplays: (groupId: string) => Promise<ReplaySummary[]>;
  replayStats: (replayId: string) => Promise<ReplayStats | null>;
}

export interface ReplayPlayerStats {
  name: string;
  platform: string;
  platformId: string | null;
  side: Side;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demolitions: number;
  secondsPlayed: number | null;
  ballchasingStats: BallchasingPlayerStats;
}

export type BallchasingStat = string | number | boolean | null;

export type BallchasingPlayerStats = Readonly<
  Record<string, Readonly<Record<string, BallchasingStat>>>
>;

export interface ReplayStats {
  rocketLeagueId: string | null;
  playedAt: Date | null;
  blueGoals: number;
  orangeGoals: number;
  players: ReplayPlayerStats[];
}

export interface StatsCandidates {
  tournamentExists: (tournamentId: string) => Promise<boolean>;
  matches: (tournamentId: string) => Promise<CandidateMatch[]>;
  eventExists: (eventId: string) => Promise<boolean>;
  eventMatches: (eventId: string) => Promise<CandidateMatch[]>;
}

export interface EventGroup {
  eventId: string;
  groupId: string;
}

export interface EventStatsGroups {
  group: (eventId: string) => Promise<string | null>;
  setGroup: (eventId: string, groupId: string | null) => Promise<void>;
  awaitingStats: (since: Date, matchId?: string) => Promise<EventGroup[]>;
}

export interface GamePlayerRecord extends ReplayPlayerStats {
  playerId: string | null;
}

export interface PlatformAccount {
  platform: string;
  platformId: string;
}

export interface PlayerLink extends PlatformAccount {
  playerId: string;
}

export interface GameReplayRecord {
  ballchasingId: string;
  rocketLeagueId: string | null;
  playedAt: Date | null;
  blueGoals: number;
  orangeGoals: number;
  players: GamePlayerRecord[];
}

export interface GameRecord {
  matchId: string;
  number: number;
  blueParticipantId: string;
  orangeParticipantId: string;
  replays: GameReplayRecord[];
  learnedLinks: PlayerLink[];
}

export interface ReplayAppend {
  replay: GameReplayRecord;
  learnedLinks: PlayerLink[];
}

export interface GameAttachment extends GameLocation {
  tournamentName: string;
  teams: [string, string];
}

export interface MatchHeatmapRow extends HeatmapPart {
  gameNumber: number;
  side: Side;
  name: string;
  platform: string;
  platformId: string | null;
  player: { id: string; name: string; slug: string } | null;
}

export interface PlayerHeatmapRow extends HeatmapPart {
  gameId: string;
}

export interface GameStatsStore {
  locations: (replayIds: string[]) => Promise<Map<string, GameLocation>>;
  excluded: (replayIds: string[]) => Promise<Set<string>>;
  withoutRatingInputs: (replayIds: string[]) => Promise<Set<string>>;
  fillRatingInputs: (replayId: string, players: readonly ReplayPlayerStats[]) => Promise<void>;
  attachment: (replayId: string) => Promise<GameAttachment | null>;
  links: (accounts: PlatformAccount[]) => Promise<PlayerLink[]>;
  save: (game: GameRecord) => Promise<TournamentStatsGame>;
  appendReplay: (
    tournamentId: string,
    location: GameLocation,
    append: ReplayAppend,
  ) => Promise<TournamentStatsGame | null>;
  game: (tournamentId: string, location: GameLocation) => Promise<TournamentStatsGame | null>;
  byMatch: (matchId: string) => Promise<MatchGameStats[]>;
  inTournament: (tournamentId: string) => Promise<TournamentStatsGame[]>;
  playerStats: (scope: StatsScope) => Promise<PlayerStatsSummary>;
  playerEvents: (playerId: string, selection: StatsSelection) => Promise<PlayerEventTally[]>;
  matchHeatmaps: (matchId: string) => Promise<MatchHeatmapRow[]>;
  playerHeatmaps: (playerId: string, scope: HeatmapScope) => Promise<PlayerHeatmapRow[]>;
  remove: (tournamentId: string, location: GameLocation) => Promise<TournamentStatsGame | null>;
  removeReplay: (
    tournamentId: string,
    location: GameLocation,
    replayId: string,
  ) => Promise<TournamentStatsGame | null>;
}

export interface PlayerLinkStore {
  accounts: (tournamentId: string) => Promise<StatsPlayerAccount[]>;
  rosters: (tournamentId: string) => Promise<StatsRoster[]>;
  onTournamentRoster: (tournamentId: string, playerId: string) => Promise<boolean>;
  link: (link: PlayerLink) => Promise<number>;
  linkInMatch: (tournamentId: string, link: PlayerLink, scope: MatchScope) => Promise<number>;
}

export interface MatchScope {
  matchId: string;
  gameNumber?: number;
}

export interface StatsImportStore {
  create: (statsImport: StatsImport) => Promise<void>;
  load: (id: string) => Promise<StatsImport | null>;
  save: (statsImport: StatsImport) => Promise<void>;
  latest: (eventId: string, limit: number) => Promise<StatsImport[]>;
  prune: (eventId: string, keep: number) => Promise<void>;
  failUnfinished: (error: string) => Promise<number>;
}

export interface StatsImportScheduler {
  schedule: (task: () => Promise<void>) => void;
}

export interface AnalysedPlayerStats {
  touches: number;
  aerialTouches: number;
  kickoffFirstTouches: number;
  possessionSeconds: number;
  averageBoost: number;
  secondsZeroBoost: number;
  bigPads: number;
  smallPads: number;
  averageSpeed: number;
  secondsSupersonic: number;
  secondsInAir: number;
  secondsDefensiveThird: number;
  secondsOffensiveThird: number;
  secondsBehindBall: number;
  secondsLastDefender: number;
  demolitionsTaken: number;
  heatmap: number[];
}

export interface AnalysedPlayer extends AnalysedIdentity, AnalysedPlayerStats {
  platform: string;
  team: 0 | 1;
}

export interface ReplayAnalysisResult {
  parserVersion: number;
  fileSize: number;
  replay: {
    rocketLeagueId: string | null;
    durationSeconds: number;
    blueGoals: number;
    orangeGoals: number;
    players: AnalysedPlayer[];
  };
}

export interface ClaimedAnalysis {
  jobId: string;
  leaseId: string;
  ballchasingId: string;
  leaseExpiresAt: Date;
  fileStored: boolean;
}

export interface LeasedAnalysis {
  attempts: number;
  players: StoredIdentity[];
}

export interface AnalysisCompletion {
  parserVersion: number;
  fileSize: number;
  durationSeconds: number;
  players: Map<string, AnalysedPlayerStats>;
}

export interface ReplayAnalysisStore {
  queueEvent: (eventId: string, requeue: boolean, now: Date) => Promise<number>;
  progress: (eventId: string) => Promise<EventReplayAnalysis>;
  claim: (now: Date, leaseMs: number) => Promise<ClaimedAnalysis | null>;
  leased: (jobId: string, leaseId: string) => Promise<LeasedAnalysis | null>;
  complete: (
    jobId: string,
    leaseId: string,
    completion: AnalysisCompletion,
    now: Date,
  ) => Promise<boolean>;
  fail: (
    jobId: string,
    leaseId: string,
    outcome: AnalysisFailureOutcome,
    error: string,
    now: Date,
  ) => Promise<boolean>;
}

export interface ReplayFiles {
  downloadUrl: (key: string, expiresInSeconds: number) => Promise<string>;
  uploadUrl: (key: string, expiresInSeconds: number) => Promise<string>;
}
