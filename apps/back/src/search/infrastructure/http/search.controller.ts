import { Controller, Get, Query } from "@nestjs/common";
import type { SearchType, TournamentEventSummary } from "@sarpbc/types";
import type { EventListing } from "../../../tournament/application/ports";
import { SearchService } from "../../application/search.service";
import { SearchQueryDto } from "./dto/search-query.dto";
import type { SearchQueryInput } from "./dto/search-query.dto";
import { mapPlayer, mapTeam } from "../../../roster/infrastructure/http/player.mapper";
import { mapEvent } from "../../../tournament/infrastructure/http/event.mapper";
import { mapTournament } from "../../../tournament/infrastructure/http/tournament.mapper";

const mapEventSummary = ({ event, stages }: EventListing) => {
  const { stages: _stages, ...summary } = mapEvent(event, stages);

  return summary satisfies TournamentEventSummary;
};

@Controller("search")
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  async search(@Query({ schema: SearchQueryDto }) query: SearchQueryInput) {
    const result = await this.run(query, query.type ?? "all");

    return {
      events: result.events.map(mapEventSummary),
      players: result.players.map((player) => mapPlayer(player)),
      teams: result.teams.map((team) => mapTeam(team)),
      total: result.total,
      tournaments: result.tournaments.map((tournament) => mapTournament(tournament)),
    };
  }

  @Get("players")
  async searchPlayers(@Query({ schema: SearchQueryDto }) query: SearchQueryInput) {
    const { players } = await this.run(query, "player");

    return players.map((player) => mapPlayer(player));
  }

  @Get("teams")
  async searchTeams(@Query({ schema: SearchQueryDto }) query: SearchQueryInput) {
    const { teams } = await this.run(query, "team");

    return teams.map((team) => mapTeam(team));
  }

  @Get("tournaments")
  async searchTournaments(@Query({ schema: SearchQueryDto }) query: SearchQueryInput) {
    const { tournaments } = await this.run(query, "tournament");

    return tournaments.map((tournament) => mapTournament(tournament));
  }

  private async run({ limit, offset, q }: SearchQueryInput, type: SearchType) {
    return await this.searchService.search({ limit, offset, query: q ?? "", type });
  }
}
