import { Module } from "@nestjs/common";
import { CountryService } from "../application/country.service";
import { RecordBookService } from "../../records/application/record-book.service";
import { RecordsModule } from "../../records/infrastructure/records.module";
import { PlayerService } from "../../roster/application/player.service";
import { RosterModule } from "../../roster/infrastructure/roster.module";
import { MatchService } from "../../tournament/application/match/match.service";
import { TournamentModule } from "../../tournament/infrastructure/tournament.module";
import { CountryController } from "./http/country.controller";

@Module({
  controllers: [CountryController],
  imports: [RecordsModule, RosterModule, TournamentModule],
  providers: [
    {
      inject: [PlayerService, MatchService, RecordBookService],
      provide: CountryService,
      useFactory: (players: PlayerService, matches: MatchService, titles: RecordBookService) =>
        new CountryService({ matches, players, titles }),
    },
  ],
})
export class CountryModule {}
