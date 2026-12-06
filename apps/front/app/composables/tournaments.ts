import type {
  TournamentDetail,
  TournamentEvent,
  TournamentListItem,
  TournamentMatchListItem,
  TournamentPathResponse,
  TournamentPlayerStatsResponse,
} from "@sarpbc/types";

interface TournamentListQuery {
  limit: number;
  offset?: number;
  pickems?: true;
  activeOnly?: true;
}

export const getAllTournaments = async (query: TournamentListQuery) => {
  const res = await apiFetch<{ tournaments?: TournamentListItem[]; count?: number }>(
    "/tournaments",
    { query },
  );

  const tournaments = res.tournaments ?? [];

  return { total: res.count ?? tournaments.length, tournaments };
};

export const getEvents = async (query: TournamentListQuery) => {
  const res = await apiFetch<{ events: TournamentEvent<TournamentListItem>[]; count: number }>(
    "/events",
    { query },
  );

  return { events: res.events, total: res.count };
};

/** Resolves `/tournaments/{segments}`, legacy stage ids included. A 404 resolves to null. */
export const resolveTournamentPath = async (segments: readonly string[]) =>
  await nullOnNotFound(
    apiFetch<TournamentPathResponse>(
      `/events/resolve/${segments.map((segment) => encodeURIComponent(segment)).join("/")}`,
    ),
  );

export const getTournamentById = async (id: string) => {
  const res = await nullOnNotFound(
    apiFetch<{ tournament?: TournamentDetail }>(`/tournaments/${id}`),
  );

  return res?.tournament ?? null;
};

export const getTournamentMatches = async (tournamentId: string) => {
  const { matches } = await apiFetch<{ matches?: TournamentMatchListItem[] }>(
    `/tournaments/${tournamentId}/matches`,
  );

  return matches ?? [];
};

export const getTournamentPlayerStats = async (tournamentId: string) =>
  await apiFetch<TournamentPlayerStatsResponse>(`/tournaments/${tournamentId}/player-stats`);

export const getEventPlayerStats = async (eventSlug: string) =>
  await apiFetch<TournamentPlayerStatsResponse>(
    `/events/${encodeURIComponent(eventSlug)}/player-stats`,
  );
