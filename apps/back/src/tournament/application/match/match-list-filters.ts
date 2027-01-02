export type MatchListKind = "upcoming" | "live" | "results";

export interface MatchListScopeFilters {
  tournamentId?: string;
  leagueId?: string;
  teamId?: string;
  playerIds?: string[];
  redistributableOnly?: boolean;
}

export interface MatchListQueryOptions extends MatchListScopeFilters {
  limit?: number;
  offset?: number;
  todayOnly?: boolean;
}
