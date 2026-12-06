import type {
  CompetitionDeletionSummary,
  DataSource,
  PandascoreExclusion,
  PlayerAwardType,
  PlayerProfileAward,
  MatchLineupInput,
  PrizeEntry,
  RosterChange,
  StatsEra,
  TournamentAwardListItem,
  TournamentPrizes,
} from "@sarpbc/types";
import type { League } from "../domain/league";
import type { Match, TournamentSummary } from "../domain/match";
import type { Tournament } from "../domain/tournament";
import type {
  TournamentParticipant,
  ParticipantSnapshot,
  ParticipantReferences,
} from "../domain/tournament-participant";
import type { TournamentEvent } from "../domain/tournament-event";
import type { ManualCandidate } from "../domain/manual-counterpart";
import type { MatchTiming } from "../domain/tournament-end";
import type { MatchDecided } from "../domain/match-decided";
import type { MatchReferences } from "../domain/match-deletion";
import type { LineupRow } from "../domain/match-lineup";
import type { StageBracket } from "../domain/bracket";
import type { DeletionEvent } from "../domain/competition-deletion";
import type {
  PandascoreExclusionEntry,
  PandascoreExclusionRef,
} from "../domain/pandascore-exclusion";
import type { UpsertPlayerCommand, UpsertTeamCommand } from "../../roster/application/imports";
import type { Player } from "../../roster/domain/player";
import type { EntityRef } from "../../common/domain/entity-ref";
import type { MatchListKind, MatchListQueryOptions } from "./match/match-list-filters";
import type { TournamentListOptions } from "./inputs";
import type { EarningsLine } from "./earnings";

/** A team's stint, open-ended while `to` is null. */
export interface TeamTenure {
  teamId: string;
  from: Date;
  to: Date | null;
}

export interface AnniversaryDay {
  month: number;
  day: number;
  timeZone: string;
  beforeYear: number;
}

export interface TournamentQueries {
  find: (options: TournamentListOptions) => Promise<[Tournament[], number]>;
  searchByName: (options: {
    name: string;
    limit?: number;
    offset?: number;
  }) => Promise<Tournament[]>;
  findById: (id: string) => Promise<Tournament | null>;
  findPandascoreWithoutMatches: () => Promise<Pick<Tournament, "id" | "name">[]>;
  findPandascoreActive: (options: {
    beginsBefore: Date;
    beganAfter: Date;
    endsAfter: Date;
  }) => Promise<{ id: string }[]>;
  getTournamentsByPlayer: (id: string) => Promise<Tournament[]>;
  getTournamentsByTeam: (id: string) => Promise<Tournament[]>;
  getTournamentsByTeamTenures: (tenures: TeamTenure[]) => Promise<Tournament[]>;
  getTournamentsWonByPlayer: (id: string) => Promise<Tournament[]>;
  getTournamentsWonByTeam: (id: string) => Promise<Tournament[]>;
  wonOnDay: (day: AnniversaryDay) => Promise<Tournament[]>;
  finalsOnDay: (day: AnniversaryDay) => Promise<Match[]>;
  knownPandascoreIds: () => Promise<Set<number>>;
  findByPandascoreId: (id: number) => Promise<Tournament | null>;
  leagues: (options: { limit: number; offset?: number }) => Promise<League[]>;
}

export interface MatchQueries {
  list: (
    kind: MatchListKind,
    options: MatchListQueryOptions & { limit: number },
  ) => Promise<[Match[], number]>;
  page: (kind: MatchListKind, options: MatchListQueryOptions) => Promise<Match[]>;
  byIds: (ids: string[]) => Promise<Match[]>;
  recentlyEnded: (options: { limit: number; minutesAgo: number }) => Promise<Match[]>;
  detail: (ref: EntityRef) => Promise<Match | null>;
  recentByTeam: (options: {
    teamId: string;
    excludeMatchId: string;
    limit: number;
  }) => Promise<Match[]>;
  betweenTeams: (options: {
    teamAId: string;
    teamBId: string;
    excludeMatchId: string;
    limit: number;
  }) => Promise<Match[]>;
  byPlayer: (id: string) => Promise<Match[]>;
  byTeam: (id: string) => Promise<Match[]>;
  byTournament: (id: string) => Promise<Match[]>;
}

export interface TournamentWriter {
  load: (id: string) => Promise<Tournament | null>;
  byPandascoreId: (id: number) => Promise<Tournament | null>;
  manualCandidates: (window: { from: Date; to: Date }) => Promise<ManualCandidate[]>;
  save: (tournament: Tournament) => Promise<void>;
  league: (id: string) => Promise<League | null>;
  leagueByPandascoreId: (id: number) => Promise<League | null>;
  saveLeague: (league: League) => Promise<void>;
  participants: (id: string) => Promise<TournamentParticipant[]>;
  saveParticipant: (participant: ParticipantSnapshot) => Promise<void>;
  setPlacements: (placements: ReadonlyMap<string, number | null>) => Promise<void>;
  removeParticipant: (id: string) => Promise<void>;
  participantReferences: (
    tournamentId: string,
    participantId: string,
  ) => Promise<ParticipantReferences>;
  teamsExist: (ids: string[]) => Promise<boolean>;
  playersExist: (ids: string[]) => Promise<boolean>;
  teamPlayers: (teamId: string) => Promise<Player[]>;
}

export interface EventStage {
  id: string;
  name: string;
  source: DataSource;
}

export interface EventWriter {
  load: (id: string) => Promise<TournamentEvent | null>;
  bySerieId: (id: number) => Promise<TournamentEvent | null>;
  unclaimedByName: (leagueId: string | null, name: string) => Promise<TournamentEvent | null>;
  slugTaken: (slug: string, exceptEventId: string | null) => Promise<boolean>;
  stageSlugTaken: (eventId: string, slug: string, exceptTournamentId: string) => Promise<boolean>;
  stages: (eventId: string) => Promise<EventStage[]>;
  save: (event: TournamentEvent) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export interface EventListing {
  event: TournamentEvent;
  stages: Tournament[];
}

export interface EventQueries {
  list: (options: TournamentListOptions) => Promise<[EventListing[], number]>;
  find: (idOrSlug: string) => Promise<EventListing | null>;
  /** Events that do not follow a PandaScore serie, newest first, including empty ones. */
  unsynced: () => Promise<EventListing[]>;
  stageId: (eventSlug: string, stageSlug: string) => Promise<string | null>;
  /** The stage that alone carries this slug across all events, for addresses from before stages moved under events. */
  uniqueStageId: (stageSlug: string) => Promise<string | null>;
}

export interface MatchWriter {
  load: (id: string) => Promise<Match | null>;
  byPandascoreId: (id: number) => Promise<Match | null>;
  save: (match: Match) => Promise<void>;
  references: (id: string) => Promise<MatchReferences>;
  remove: (id: string) => Promise<void>;
  timings: (tournamentId: string) => Promise<MatchTiming[]>;
  tournament: (id: string) => Promise<TournamentSummary | null>;
  participants: (tournamentId: string) => Promise<TournamentParticipant[]>;
  bracket: (tournamentId: string) => Promise<StageBracket>;
  /** The stage's matches without a PandaScore id. */
  unclaimed: (tournamentId: string) => Promise<Match[]>;
}

export interface RosterIdentityWriter {
  upsertTeam: (command: UpsertTeamCommand) => Promise<{ id: string }>;
  upsertPlayer: (
    command: UpsertPlayerCommand,
    currentTeamId?: string | null,
  ) => Promise<{ id: string }>;
  /** The local teams following these PandaScore ids, directly or through an alias; creates none. */
  teamIdsByPandascoreIds: (ids: readonly number[]) => Promise<ReadonlyMap<number, string>>;
}

export type AwardParticipantRef = { participantId: string } | { teamId: string };

export interface AwardContext {
  tournament: { id: string; name: string; source: DataSource } | null;
  participant: { id: string; name: string; playerIds: string[] } | null;
  player: { id: string; name: string; slug: string } | null;
}

export interface AwardWriter {
  context: (
    tournamentId: string,
    participant: AwardParticipantRef,
    playerId: string,
  ) => Promise<AwardContext>;
  create: (input: {
    tournamentId: string;
    participantId: string;
    playerId: string;
    awardType: PlayerAwardType;
    sourceUrl: string | null;
  }) => Promise<TournamentAwardListItem>;
  remove: (tournamentId: string, awardId: string) => Promise<boolean>;
  removeType: (tournamentId: string, awardType: PlayerAwardType) => Promise<void>;
  setSource: (awardId: string, sourceUrl: string | null) => Promise<TournamentAwardListItem | null>;
}

export interface AwardQueries {
  byPlayer: (id: string) => Promise<PlayerProfileAward[] | null>;
  byTournament: (id: string) => Promise<TournamentAwardListItem[] | null>;
}

export interface EarningsScope {
  redistributableOnly: boolean;
  /** Keeps the prizes of tournaments dated in this era only. */
  era?: StatsEra | null;
}

export interface PrizeQueries {
  tournamentSource: (id: string) => Promise<DataSource | null>;
  byTournament: (id: string) => Promise<TournamentPrizes | null>;
  byTeam: (id: string, scope: EarningsScope) => Promise<EarningsLine[]>;
  byPlayer: (id: string, scope: EarningsScope) => Promise<EarningsLine[]>;
}

export interface PrizeParticipant {
  teamId: string;
  playerIds: string[];
}

export interface PrizeWriter {
  tournamentExists: (id: string) => Promise<boolean>;
  participants: (tournamentId: string) => Promise<PrizeParticipant[]>;
  entries: (tournamentId: string) => Promise<PrizeEntry[]>;
  replace: (tournamentId: string, entries: PrizeEntry[]) => Promise<void>;
}

export interface PrizeTransaction {
  run: <T>(work: (scope: Pick<CompetitionWriteScope, "prizes">) => Promise<T>) => Promise<T>;
}

export interface AwardTransaction {
  run: <T>(work: (scope: Pick<CompetitionWriteScope, "awards">) => Promise<T>) => Promise<T>;
}

export interface PlayerLineupRow {
  matchId: string;
  participantId: string;
  rosterIds: string[];
}

export interface LineupQueries {
  byMatch: (matchId: string) => Promise<LineupRow[]>;
  byPlayer: (playerId: string) => Promise<PlayerLineupRow[]>;
}

export interface LineupWriter {
  activePlayersExist: (ids: string[]) => Promise<boolean>;
  replace: (matchId: string, lineups: MatchLineupInput[]) => Promise<void>;
}

export interface CompetitionDeletionQueries {
  event: (id: string) => Promise<DeletionEvent | null>;
  /** The event holding the stage, with every one of its stages. */
  eventOfStage: (stageId: string) => Promise<DeletionEvent | null>;
  /** Counts what deleting these stages removes, and the event's own rows when `eventId` goes too. */
  summary: (scope: {
    stageIds: readonly string[];
    eventId: string | null;
  }) => Promise<CompetitionDeletionSummary>;
}

/** Each step removes rows whose foreign keys would otherwise block the next one. */
export interface CompetitionDeletionWriter extends Pick<
  CompetitionDeletionQueries,
  "event" | "eventOfStage"
> {
  matchIds: (stageIds: readonly string[]) => Promise<string[]>;
  /** Links into or out of these matches. */
  removeBracketLinks: (matchIds: readonly string[]) => Promise<void>;
  removeMatchResults: (matchIds: readonly string[]) => Promise<void>;
  removePicks: (matchIds: readonly string[]) => Promise<void>;
  /** Their games, replays, game stat rows and lineups cascade. */
  removeMatches: (matchIds: readonly string[]) => Promise<void>;
  removeAwards: (stageIds: readonly string[]) => Promise<void>;
  removePrizes: (stageIds: readonly string[]) => Promise<void>;
  removeParticipants: (stageIds: readonly string[]) => Promise<void>;
  /** Circuit entries and stats imports cascade; season path entries and facts lose their link. */
  removeStages: (stageIds: readonly string[]) => Promise<void>;
}

/** Match comments go through the reply feature's deletion path, with their notifications and reports. */
export interface MatchCommentDeletion {
  deleteForMatch: (matchId: string) => Promise<void>;
}

export interface PandascoreExclusionWriter {
  excluded: (ref: PandascoreExclusionRef) => Promise<boolean>;
  /** Keeps the first record of an id already excluded. */
  add: (entry: PandascoreExclusionEntry) => Promise<void>;
  remove: (ref: PandascoreExclusionRef) => Promise<boolean>;
}

export interface PandascoreExclusionQueries {
  list: () => Promise<PandascoreExclusion[]>;
  excludedIds: () => Promise<{ tournaments: Set<number>; series: Set<number> }>;
}

export type PandascoreLinkChange = Omit<Extract<RosterChange, { kind: "link_pandascore" }>, "kind">;

/** Staff review of an uncertain link between a PandaScore tournament and a manual stage. */
export interface PandascoreLinkProposals {
  /** Pending while any proposal for this id awaits review, else rejected when one was rejected. */
  status: (pandascoreId: number) => Promise<"pending" | "rejected" | null>;
  propose: (change: PandascoreLinkChange) => Promise<void>;
}

export interface MergeParticipant {
  id: string;
  teamId: string | null;
}

export interface MergeStageMatch {
  id: string;
  pandascoreId: number | null;
  name: string;
  beginAt: Date | null;
  participants: MergeParticipant[];
}

export interface MovedAttachments {
  games: number;
  lineups: number;
  comments: number;
  picks: number;
  streams: number;
  viewership: number;
  vods: number;
}

/**
 * Moves what a duplicate stage holds onto the stage it duplicates. Reads and writes go straight to
 * the database, before the ORM loads any of these rows, so nothing it changes is read stale.
 */
export interface CompetitionMergeWriter {
  matches: (stageId: string) => Promise<MergeStageMatch[]>;
  participants: (stageId: string) => Promise<MergeParticipant[]>;
  /**
   * Moves each kind of attachment the target match lacks (games with their replays and stats,
   * lineups, streams, viewership, VODs), the comments, and the picks of users without one on the
   * target; `participants` maps the source's participants to the target's.
   */
  moveAttachments: (
    fromMatchId: string,
    toMatchId: string,
    participants: ReadonlyMap<string, string>,
  ) => Promise<MovedAttachments>;
  moveParticipant: (participantId: string, stageId: string) => Promise<void>;
  /** Moves the match with its scores, lineups, games and picks, remapping their participants. */
  moveMatch: (
    matchId: string,
    stageId: string,
    participants: ReadonlyMap<string, string>,
  ) => Promise<void>;
  /** Deletes an event that holds no stage any more. */
  removeEvent: (eventId: string) => Promise<void>;
}

export interface CompetitionWriteScope {
  tournaments: TournamentWriter;
  events: EventWriter;
  matches: MatchWriter;
  rosters: RosterIdentityWriter;
  awards: AwardWriter;
  prizes: PrizeWriter;
  lineups: LineupWriter;
  deletions: CompetitionDeletionWriter;
  comments: MatchCommentDeletion;
  exclusions: PandascoreExclusionWriter;
  linkProposals: PandascoreLinkProposals;
  merges: CompetitionMergeWriter;
}

export interface CompetitionTransaction {
  run: <T>(work: (scope: CompetitionWriteScope) => Promise<T>) => Promise<T>;
}

export interface SyncCursor {
  getLastSyncAt: () => Promise<Date | null>;
  setLastSyncAt: (date: Date) => Promise<void>;
}

export interface CompetitionCache {
  invalidateTournament: (id: string) => Promise<void>;
}

export interface CompetitionEvents {
  publish: (event: MatchDecided) => Promise<void>;
}

export interface CompetitionDiagnostics {
  error: (message: string, cause: unknown) => void;
  warn: (message: string, context: Record<string, string | number | readonly string[]>) => void;
}
