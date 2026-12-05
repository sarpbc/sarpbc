import type { SearchType } from "@sarpbc/types";
import type { Player } from "../../../roster/domain/player";
import type { Team } from "../../../roster/domain/team";
import type { Tournament } from "../../../tournament/domain/tournament";
import type { EventListing } from "../../../tournament/application/ports";

export interface SearchResult {
  events: EventListing[];
  players: Player[];
  teams: Team[];
  tournaments: Tournament[];
  total: {
    events: number;
    players: number;
    teams: number;
    tournaments: number;
  };
}

export interface SearchParams {
  query: string;
  type: SearchType;
  limit: number;
  offset: number;
}
