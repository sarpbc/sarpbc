import type { MatchResultsResponse, MatchVod, UpcomingMatchesResponse } from "@sarpbc/types";
import type { MatchDetailWire } from "~/types/matches";
import { matchDetailFromWire } from "~/utils/match-detail";
import { createSharedServerLoad } from "~/utils/shared-server-load";

interface MatchesListQuery {
  limit: number;
  offset?: number;
}

const listQuery = ({ limit, offset }: MatchesListQuery) => ({
  limit,
  offset: offset !== undefined && offset > 0 ? offset : undefined,
});

export const getUpcomingMatches = async (query: MatchesListQuery) =>
  await apiFetch<UpcomingMatchesResponse>("/matches/upcoming", { query: listQuery(query) });

export const getMatchesResults = async (query: MatchesListQuery) =>
  await apiFetch<MatchResultsResponse>("/matches/results", { query: listQuery(query) });

const sharedUpcomingSidebar = createSharedServerLoad(
  async () => await getUpcomingMatches({ limit: 10 }),
);

const sharedResultsSidebar = createSharedServerLoad(
  async () => await getMatchesResults({ limit: 8 }),
);

/** Rendered on every SSR page: the server shares one response across requests. */
export const getSidebarUpcomingMatches = async () =>
  import.meta.server ? await sharedUpcomingSidebar() : await getUpcomingMatches({ limit: 10 });

/** Rendered on every SSR page: the server shares one response across requests. */
export const getSidebarMatchesResults = async () =>
  import.meta.server ? await sharedResultsSidebar() : await getMatchesResults({ limit: 8 });

export const getMatchById = async (id: string) =>
  matchDetailFromWire(await apiFetch<MatchDetailWire>(`/matches/${id}`));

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
