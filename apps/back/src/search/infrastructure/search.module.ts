import { PlayerService } from "../../roster/application/player.service";
import { TeamService } from "../../roster/application/team.service";
import {
  EVENT_QUERIES,
  TOURNAMENT_QUERIES,
} from "../../tournament/infrastructure/competition-queries.tokens";
import { Module } from "@nestjs/common";
import { SearchController } from "./http/search.controller";
import { SearchService } from "../application/search.service";
import { RosterModule } from "../../roster/infrastructure/roster.module";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { construct } from "../../common/infrastructure/construct";

@Module({
  controllers: [SearchController],

  imports: [RosterModule, TournamentModule],
  providers: [
    construct(SearchService, [PlayerService, TeamService, TOURNAMENT_QUERIES, EVENT_QUERIES]),
  ],
})
export class SearchModule {}
