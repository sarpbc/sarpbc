import type {
  MatchGameStats,
  StatsPlayerAccount,
  StatsRoster,
  TournamentStatsGame,
} from "@sarpbc/types";
import type { StatsSelection } from "../domain/stats-period";
import type { PlayerEventTally, PlayerStatsSummary, StatsScope } from "../domain/player-stats";
import type { CandidateMatch, GameLocation, ReplaySummary, Side } from "../domain/replay-matching";
import type { StatsImport } from "../domain/stats-import";

export interface BallchasingSource {
  groupReplays: (groupId: string) => Promise<ReplaySummary[]>;
  /** Null while Ballchasing has not finished processing the replay. */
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
  /** Rating inputs; null where Ballchasing reports none. */
  secondsPlayed: number | null;
  score: number | null;
  stolenBigPads: number | null;
}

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
  /** The matches of every stage of the event, whatever folder of the group their replays sit in. */
  eventMatches: (eventId: string) => Promise<CandidateMatch[]>;
}

export interface EventGroup {
  eventId: string;
  groupId: string;
}

export interface EventStatsGroups {
  group: (eventId: string) => Promise<string | null>;
  setGroup: (eventId: string, groupId: string | null) => Promise<void>;
  /**
   * Events with a group and a decided, unforfeited match without stats that finished after
   * `since`; with `matchId`, only that match's event when the match qualifies.
   */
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
  /** Links taught by unique roster-name matches; an existing link is never replaced. */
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

export interface GameStatsStore {
  locations: (replayIds: string[]) => Promise<Map<string, GameLocation>>;
  excluded: (replayIds: string[]) => Promise<Set<string>>;
  /** The stored replays among these with a player row Ballchasing has not filled the rating inputs of. */
  withoutRatingInputs: (replayIds: string[]) => Promise<Set<string>>;
  /** Fills the rating inputs of a stored replay's player rows, matched by account, else by name. */
  fillRatingInputs: (replayId: string, players: readonly ReplayPlayerStats[]) => Promise<void>;
  attachment: (replayId: string) => Promise<GameAttachment | null>;
  links: (accounts: PlatformAccount[]) => Promise<PlayerLink[]>;
  /**
   * Saves the game, its replays, their player rows and its learned links atomically, links
   * earlier unlinked rows of each learned account and clears any staff exclusion of its replays.
   */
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
  /** One tally per event and team the player played redistributable games for. */
  playerEvents: (playerId: string, selection: StatsSelection) => Promise<PlayerEventTally[]>;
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
  /**
   * Replaces the account's link and repoints its unlinked rows and those of its previous player
   * atomically, keeping rows tied to another player; returns the rows repointed.
   */
  link: (link: PlayerLink) => Promise<number>;
  /** Points the account's rows in one match of the tournament, or one game of it, at the player without touching its link; returns the rows repointed. */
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
  /** Deletes the event's imports older than its `keep` latest ones. */
  prune: (eventId: string, keep: number) => Promise<void>;
  failUnfinished: (error: string) => Promise<number>;
}

export interface StatsImportScheduler {
  schedule: (task: () => Promise<void>) => void;
}
