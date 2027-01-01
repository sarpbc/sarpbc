import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { construct } from "../../common/infrastructure/construct";
import { RedisModule } from "../../infrastructure/redis/redis.module";
import { RedisService } from "../../infrastructure/redis/redis.service";
import { RankingWeightsService } from "../application/ranking-weights.service";
import { RankingService } from "../application/ranking.service";
import { CachedRankingRead } from "./cache/cached-ranking.read";
import { RankingCacheListener } from "./ranking-cache.listener";
import { RankingWeightsController } from "./http/ranking-weights.controller";
import { RankingController } from "./http/ranking.controller";
import { RankingWeightsStore } from "./persistence/ranking-weights.store";
import { RankingQueries } from "./persistence/ranking.queries";

@Module({
  controllers: [RankingController, RankingWeightsController],
  imports: [RedisModule],
  providers: [
    RankingCacheListener,
    construct(CachedRankingRead, [RankingService, RedisService]),
    {
      inject: [EntityManager],
      provide: RankingService,
      useFactory: (em: EntityManager) =>
        new RankingService(new RankingQueries(em), new RankingWeightsStore(em)),
    },
    {
      inject: [EntityManager],
      provide: RankingWeightsService,
      useFactory: (em: EntityManager) => new RankingWeightsService(new RankingWeightsStore(em)),
    },
  ],
})
export class RankingModule {}
