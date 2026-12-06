import { isNonEmptyString } from "@sarpbc/utils";
import type { MatchResultsResponse, MatchVod, UpcomingMatchesResponse } from "@sarpbc/types";
import type { MatchDetailWire } from "~/types/matches";
import { matchDetailFromWire } from "~/utils/match-detail";
import { createSharedServerLoad } from "~/utils/shared-server-load";

export interface MatchesListQuery {
  limit?: number;
  offset?: number;
  leagueId?: string;
  tournamentId?: string;
}

const matchesPath = (path: string, query?: MatchesListQuery) => {
  const params = new URLSearchParams();

  if (query?.limit !== undefined) {
    params.set("limit", String(query.limit));
  }

  if (query?.offset !== undefined && query.offset > 0) {
    params.set("offset", String(query.offset));
  }

  if (isNonEmptyString(query?.leagueId)) {
    params.set("leagueId", query.leagueId);
  }

  if (isNonEmptyString(query?.tournamentId)) {
    params.set("tournamentId", query.tournamentId);
  }

  const search = params.toString();

  return search ? `${path}?${search}` : path;
};

export const getUpcomingMatches = async (query?: MatchesListQuery) =>
  await apiFetch<UpcomingMatchesResponse>(matchesPath("/matches/upcoming", query), {
    method: "GET",
  });

export const getMatchesResults = async (query?: MatchesListQuery) =>
  await apiFetch<MatchResultsResponse>(matchesPath("/matches/results", query), {
    method: "GET",
  });

const SIDEBAR_UPCOMING_QUERY = { limit: 10 } satisfies MatchesListQuery;
const SIDEBAR_RESULTS_QUERY = { limit: 8 } satisfies MatchesListQuery;

const sharedUpcomingSidebar = createSharedServerLoad(
  async () => await getUpcomingMatches(SIDEBAR_UPCOMING_QUERY),
);

const sharedResultsSidebar = createSharedServerLoad(
  async () => await getMatchesResults(SIDEBAR_RESULTS_QUERY),
);

/** Rendered on every SSR page: the server shares one response across requests. */
export const getSidebarUpcomingMatches = async function getSidebarUpcomingMatches() {
  return import.meta.server
    ? await sharedUpcomingSidebar()
    : await getUpcomingMatches(SIDEBAR_UPCOMING_QUERY);
};

export const getSidebarMatchesResults = async function getSidebarMatchesResults() {
  return import.meta.server
    ? await sharedResultsSidebar()
    : await getMatchesResults(SIDEBAR_RESULTS_QUERY);
};

export const getMatchById = async (id: string) => {
  const response = await apiFetch<MatchDetailWire>(`/matches/${id}`, {
    method: "GET",
  });

  return matchDetailFromWire(response);
};

export const setMatchVods = async (matchId: string, vods: Omit<MatchVod, "source">[]) => {
  const response = await apiFetch<{ match: { vods: MatchVod[] } }>(
    `/tournaments/matches/${matchId}/vods`,
    { body: { vods }, method: "PUT" },
  );

  return response.match.vods;
};

export type EditableMatchStatus = "not_started" | "running" | "finished";

export const updateMatchResult = async (
  matchId: string,
  body: { status: EditableMatchStatus; results?: { participantId: string; score: number }[] },
) => {
  await apiFetch(`/tournaments/matches/${matchId}`, { body, method: "PATCH" });
};
