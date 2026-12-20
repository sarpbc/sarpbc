import type { Provider } from "@nestjs/common";
import { PlayerComparisonService } from "../../career/application/player-comparison.service";
import { CachedOverallPlayerStatsRead } from "../../match-stats/infrastructure/cache/cached-overall-player-stats.read";
import type { GameStatsStore } from "../../match-stats/application/ports";
import { PlayerCareerStatsService } from "../../match-stats/application/player-career-stats.service";
import { GAME_STATS_STORE } from "../../match-stats/infrastructure/game-stats.tokens";
import { OnThisDayService } from "../../on-this-day/application/on-this-day.service";
import { RecordBookService } from "../../records/application/record-book.service";
import { TransferService } from "../../roster/application/transfer.service";
import { ManualGameService } from "../../match-stats/application/manual-game.service";
import { ReplayAnalysisService } from "../../match-stats/application/replay-analysis.service";
import { StatsImportService } from "../../match-stats/application/stats-import.service";
import { StatsPlayerLinkService } from "../../match-stats/application/stats-player-link.service";
import { TournamentPlayerStatsService } from "../../match-stats/application/tournament-player-stats.service";
import { NewsService } from "../../news/application/news.service";
import { NewsNoteService } from "../../news/application/news-note.service";
import { ContractService } from "../../roster/application/contract.service";
import { PlayerService } from "../../roster/application/player.service";
import { TeamService } from "../../roster/application/team.service";
import { RosterProposalService } from "../../roster-proposal/application/roster-proposal.service";
import { ManualCatalogService } from "../../tournament/application/manual-catalog.service";
import { ManualTournamentService } from "../../tournament/application/manual-tournament.service";
import { MatchService } from "../../tournament/application/match/match.service";
import { MatchLineupService } from "../../tournament/application/match/match-lineup.service";
import type { EventQueries, TournamentQueries } from "../../tournament/application/ports";
import { PlayerAwardService } from "../../tournament/application/player-award.service";
import { SyncNewTournamentsUseCase } from "../../tournament/application/sync/sync-new-tournaments.use-case";
import { SyncPandascoreTournamentUseCase } from "../../tournament/application/sync/sync-pandascore-tournament.use-case";
import { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";
import {
  EVENT_QUERIES,
  TOURNAMENT_QUERIES,
} from "../../tournament/infrastructure/competition-queries.tokens";

interface QueryToken<T> {
  readonly token: symbol;
  readonly provides?: T;
}

const query = <T>(token: symbol) => {
  const queryToken: QueryToken<T> = { token };

  return queryToken;
};

const SERVICES = {
  catalogService: ManualCatalogService,
  contractService: ContractService,
  events: query<EventQueries>(EVENT_QUERIES),
  gameStats: query<GameStatsStore>(GAME_STATS_STORE),
  manualGameService: ManualGameService,
  manualTournamentService: ManualTournamentService,
  matchLineupService: MatchLineupService,
  matchService: MatchService,
  newsNoteService: NewsNoteService,
  newsService: NewsService,
  onThisDayService: OnThisDayService,
  overallPlayerStats: CachedOverallPlayerStatsRead,
  pandascoreNewTournamentsSync: SyncNewTournamentsUseCase,
  pandascoreTournamentSync: SyncPandascoreTournamentUseCase,
  playerAwardService: PlayerAwardService,
  playerCareerStatsService: PlayerCareerStatsService,
  playerComparisonService: PlayerComparisonService,
  playerService: PlayerService,
  recordBookService: RecordBookService,
  replayAnalysisService: ReplayAnalysisService,
  rosterProposalService: RosterProposalService,
  statsImportService: StatsImportService,
  statsPlayerLinkService: StatsPlayerLinkService,
  teamService: TeamService,
  tournamentPlayerStatsService: TournamentPlayerStatsService,
  tournamentPrizeService: TournamentPrizeService,
  tournaments: query<TournamentQueries>(TOURNAMENT_QUERIES),
  transferService: TransferService,
};

type Provided<Entry> =
  Entry extends QueryToken<infer Service>
    ? Service
    : Entry extends abstract new (...args: never[]) => infer Service
      ? Service
      : never;

export type McpServices = { [Name in keyof typeof SERVICES]: Provided<(typeof SERVICES)[Name]> };

export const MCP_SERVICES = Symbol("McpServices");

const names = Object.keys(SERVICES);

export const mcpServicesProvider: Provider = {
  inject: Object.values(SERVICES).map((entry) => ("token" in entry ? entry.token : entry)),
  provide: MCP_SERVICES,
  useFactory: (...services: unknown[]) =>
    Object.fromEntries(names.map((name, index) => [name, services[index]])),
};
