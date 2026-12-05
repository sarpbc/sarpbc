import type { SearchType } from "@sarpbc/types";
import type { PlayerService } from "../../roster/application/player.service";
import type { TeamService } from "../../roster/application/team.service";
import type {
  EventListing,
  EventQueries,
  TournamentQueries,
} from "../../tournament/application/ports";
import { SearchParams } from "./models/search-result";
import type { Player } from "../../roster/domain/player";
import type { Team } from "../../roster/domain/team";
import type { Tournament } from "../../tournament/domain/tournament";

const pageForEachKind = ({ type, limit, offset }: SearchParams) => {
  const mixed = type === "all";

  return {
    limit: mixed ? Math.ceil(limit / 2) : limit,
    offset: mixed ? Math.floor(offset / 2) : offset,
  };
};

const includes = (type: SearchType, kind: Exclude<SearchType, "all">) =>
  type === "all" || type === kind;

export class SearchService {
  constructor(
    private readonly playerService: Pick<PlayerService, "find">,
    private readonly teamService: Pick<TeamService, "find">,
    private readonly tournamentService: Pick<TournamentQueries, "searchByName">,
    private readonly eventService: Pick<EventQueries, "list">,
  ) {}

  async search(params: SearchParams) {
    const { query, type } = params;
    const page = { name: query, ...pageForEachKind(params) };

    let players: Player[] = [];
    let teams: Team[] = [];
    let tournaments: Tournament[] = [];
    let events: EventListing[] = [];

    if (includes(type, "player")) {
      players = await this.playerService.find(page);
    }

    if (includes(type, "team")) {
      teams = await this.teamService.find(page);
    }

    if (includes(type, "tournament")) {
      tournaments = await this.tournamentService.searchByName(page);
    }

    if (includes(type, "event")) {
      [events] = await this.eventService.list(page);
    }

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
