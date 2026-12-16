import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { RankingWeightsService } from "../application/ranking-weights.service";
import { RankingService } from "../application/ranking.service";
import { RankingWeightsController } from "./http/ranking-weights.controller";
import { RankingController } from "./http/ranking.controller";
import { RankingWeightsStore } from "./persistence/ranking-weights.store";
import { RankingQueries } from "./persistence/ranking.queries";

@Module({
  controllers: [RankingController, RankingWeightsController],
  providers: [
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
