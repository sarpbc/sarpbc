import type { SearchType } from "@sarpbc/types";
import type { PlayerService } from "../../roster/application/player.service";
import type { TeamService } from "../../roster/application/team.service";
import type { EventQueries, TournamentQueries } from "../../tournament/application/ports";

export interface SearchParams {
  query: string;
  type: SearchType;
  limit: number;
  offset: number;
}

const includes = (type: SearchType, kind: Exclude<SearchType, "all">) =>
  type === "all" || type === kind;

export class SearchService {
  constructor(
    private readonly playerService: Pick<PlayerService, "find">,
    private readonly teamService: Pick<TeamService, "find">,
    private readonly tournamentService: Pick<TournamentQueries, "searchByName">,
    private readonly eventService: Pick<EventQueries, "list">,
  ) {}

  async search({ query, type, limit, offset }: SearchParams) {
    const mixed = type === "all";

    const page = {
      limit: mixed ? Math.ceil(limit / 2) : limit,
      name: query,
      offset: mixed ? Math.floor(offset / 2) : offset,
    };

    const players = includes(type, "player") ? await this.playerService.find(page) : [];

    const teams = includes(type, "team") ? await this.teamService.find(page) : [];

    const tournaments = includes(type, "tournament")
      ? await this.tournamentService.searchByName(page)
      : [];

    const [events] = includes(type, "event") ? await this.eventService.list(page) : [[]];

    return {
      events,
      players,
      teams,
      total: {
        events: events.length,
        players: players.length,
        teams: teams.length,
        tournaments: tournaments.length,
      },
      tournaments,
    };
  }
}
