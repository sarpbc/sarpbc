import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EntityManager } from "@mikro-orm/postgresql";
import { MikroOrmModule } from "@mikro-orm/nestjs";
import { log } from "evlog";
import { ManualGameService } from "../application/manual-game.service";
import { HeatmapService } from "../application/heatmap.service";
import { PlayerCareerStatsService } from "../application/player-career-stats.service";
import type { GameStatsStore, StatsCandidates } from "../application/ports";
import { StatsImportService } from "../application/stats-import.service";
import { ReplayAnalysisService } from "../application/replay-analysis.service";
import { StatsPlayerLinkService } from "../application/stats-player-link.service";
import { TournamentPlayerStatsService } from "../application/tournament-player-stats.service";
import { BallchasingClient } from "./ballchasing/ballchasing-client";
import { GAME_STATS_STORE } from "./game-stats.tokens";
import { RedisModule } from "../../infrastructure/redis/redis.module";
import { RedisService } from "../../infrastructure/redis/redis.service";
import { ContentVersionModule } from "../../infrastructure/content-version/content-version.module";
import { ContentVersionReader } from "../../infrastructure/content-version/content-version.reader";
import { CachedOverallPlayerStatsRead } from "./cache/cached-overall-player-stats.read";
import { CachedPlayerCareerStatsRead } from "./cache/cached-player-career-stats.read";
import { InterruptedImportsSweeper } from "./interrupted-imports.sweeper";
import { MatchHeatmapsController } from "./http/match-heatmaps.controller";
import { PlayerCareerStatsController } from "./http/player-career-stats.controller";
import { PlayerStatsController } from "./http/player-stats.controller";
import { StatsGameController } from "./http/stats-game.controller";
import { StatsImportController } from "./http/stats-import.controller";
import { StatsPlayerLinkController } from "./http/stats-player-link.controller";
import { ReplayAnalysisController } from "./http/replay-analysis.controller";
import { ReplayWorkerController } from "./http/replay-worker.controller";
import { ReplayWorkerGuard } from "./http/replay-worker.guard";
import { ReplayAnalysis } from "./persistence/replay-analysis.entity";
import { MikroOrmReplayAnalysisStore } from "./persistence/replay-analysis.store";
import { R2ReplayFiles } from "./storage/r2-replay-files";
import { R2Service } from "../../storage/infrastructure/r2.service";
import { StorageModule } from "../../storage/infrastructure/storage.module";
import { EventBallchasingGroup } from "./persistence/event-ballchasing-group.entity";
import { MikroOrmEventStatsGroups } from "./persistence/event-stats-groups.store";
import { MatchGame } from "./persistence/match-game.entity";
import { MatchGameExclusion } from "./persistence/match-game-exclusion.entity";
import { MatchGamePlayer } from "./persistence/match-game-player.entity";
import { MatchGameReplay } from "./persistence/match-game-replay.entity";
import { MatchStatsImport } from "./persistence/match-stats-import.entity";
import { PlayerPlatformLink } from "./persistence/player-platform-link.entity";
import { MikroOrmGameStatsStore } from "./persistence/match-stats.store";
import { MikroOrmPlayerLinkStore } from "./persistence/player-link.store";
import { MikroOrmStatsCandidates } from "./persistence/stats-candidates.store";
import { MikroOrmStatsImportStore } from "./persistence/stats-import.store";
import { StatsImportRunner } from "./stats-import.runner";
import { StatsSyncJobs } from "./stats-sync.jobs";
import { construct } from "../../common/infrastructure/construct";

const BALLCHASING_SOURCE = Symbol("BallchasingSource");
const STATS_CANDIDATES = Symbol("StatsCandidates");

@Module({
  controllers: [
    StatsImportController,
    StatsPlayerLinkController,
    StatsGameController,
    PlayerStatsController,
    MatchHeatmapsController,
    PlayerCareerStatsController,
    ReplayAnalysisController,
    ReplayWorkerController,
  ],
  exports: [
    GAME_STATS_STORE,
    StatsImportService,
    StatsPlayerLinkService,
    ManualGameService,
    TournamentPlayerStatsService,
    PlayerCareerStatsService,
    CachedOverallPlayerStatsRead,
    ReplayAnalysisService,
  ],
  imports: [
    RedisModule,
    ContentVersionModule,
    StorageModule,
    MikroOrmModule.forFeature([
      EventBallchasingGroup,
      MatchGame,
      MatchGameExclusion,
      MatchGamePlayer,
      MatchGameReplay,
      MatchStatsImport,
      PlayerPlatformLink,
      ReplayAnalysis,
    ]),
  ],
  providers: [
    {
      inject: [ConfigService],
      provide: BALLCHASING_SOURCE,
      useFactory: (config: ConfigService) => {
        const apiKey = config.get<string>("ballchasing.apiKey");

        return apiKey !== undefined && apiKey !== "" ? new BallchasingClient(apiKey) : null;
      },
    },
    { ...construct(MikroOrmStatsCandidates, [EntityManager]), provide: STATS_CANDIDATES },
    { ...construct(MikroOrmGameStatsStore, [EntityManager]), provide: GAME_STATS_STORE },
    construct(TournamentPlayerStatsService, [GAME_STATS_STORE]),
    construct(PlayerCareerStatsService, [GAME_STATS_STORE]),
    construct(HeatmapService, [GAME_STATS_STORE]),
    {
      inject: [TournamentPlayerStatsService, RedisService, ContentVersionReader],
      provide: CachedOverallPlayerStatsRead,
      useFactory: (
        stats: TournamentPlayerStatsService,
        redis: RedisService,
        versions: ContentVersionReader,
      ) => new CachedOverallPlayerStatsRead(stats, redis, async () => await versions.current()),
    },
    {
      inject: [PlayerCareerStatsService, RedisService, ContentVersionReader],
      provide: CachedPlayerCareerStatsRead,
      useFactory: (
        stats: PlayerCareerStatsService,
        redis: RedisService,
        versions: ContentVersionReader,
      ) => new CachedPlayerCareerStatsRead(stats, redis, async () => await versions.current()),
    },
    {
      inject: [EntityManager, STATS_CANDIDATES],
      provide: StatsPlayerLinkService,
      useFactory: (em: EntityManager, candidates: StatsCandidates) =>
        new StatsPlayerLinkService(candidates, new MikroOrmPlayerLinkStore(em)),
    },
    construct(ManualGameService, [BALLCHASING_SOURCE, STATS_CANDIDATES, GAME_STATS_STORE]),
    {
      inject: [
        EntityManager,
        BALLCHASING_SOURCE,
        STATS_CANDIDATES,
        GAME_STATS_STORE,
        StatsImportRunner,
      ],
      provide: StatsImportService,
      useFactory: (
        em: EntityManager,
        source: BallchasingClient | null,
        candidates: StatsCandidates,
        games: GameStatsStore,
        runner: StatsImportRunner,
      ) =>
        new StatsImportService(
          source,
          candidates,
          new MikroOrmEventStatsGroups(em),
          games,
          new MikroOrmStatsImportStore(em),
          runner,
          (error) => {
            log.error({
              component: StatsImportService.name,
              error: error instanceof Error ? error : new Error(String(error)),
            });
          },
        ),
    },
    {
      inject: [EntityManager, STATS_CANDIDATES, R2Service],
      provide: ReplayAnalysisService,
      useFactory: (em: EntityManager, candidates: StatsCandidates, r2: R2Service) =>
        new ReplayAnalysisService(
          candidates,
          new MikroOrmReplayAnalysisStore(em),
          new R2ReplayFiles(r2),
        ),
    },
    ReplayWorkerGuard,
    StatsImportRunner,
    StatsSyncJobs,
    InterruptedImportsSweeper,
  ],
})
export class MatchStatsModule {}
