import { Module } from "@nestjs/common";
import { PlayerComparisonService } from "../application/player-comparison.service";
import { ContractService } from "../../roster/application/contract.service";
import { PlayerService } from "../../roster/application/player.service";
import { RosterModule } from "../../roster/infrastructure/roster.module";
import { MatchService } from "../../tournament/application/match/match.service";
import { PlayerAwardService } from "../../tournament/application/player-award.service";
import type { TournamentQueries } from "../../tournament/application/ports";
import { TournamentPrizeService } from "../../tournament/application/tournament-prize.service";
import { TOURNAMENT_QUERIES } from "../../tournament/infrastructure/competition-queries.tokens";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { PlayerComparisonController } from "./http/player-comparison.controller";

@Module({
  controllers: [PlayerComparisonController],
  exports: [PlayerComparisonService],
  imports: [RosterModule, TournamentModule],
  providers: [
    {
      inject: [
        PlayerService,
        ContractService,
        TOURNAMENT_QUERIES,
        MatchService,
        TournamentPrizeService,
        PlayerAwardService,
      ],
      provide: PlayerComparisonService,
      useFactory: (
        players: PlayerService,
        contracts: ContractService,
        tournaments: TournamentQueries,
        matches: MatchService,
        prizes: TournamentPrizeService,
        awards: PlayerAwardService,
      ) =>
        new PlayerComparisonService({
          awards,
          contracts,
          matches,
          players,
          prizes,
          tournaments,
        }),
    },
  ],
})
export class CareerModule {}
