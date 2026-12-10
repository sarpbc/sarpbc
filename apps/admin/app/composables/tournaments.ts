import type {
  AppendReplayInput,
  AttachReplayInput,
  CompetitionDeletionPreview,
  EventInput,
  EventReplayAnalysis,
  EventStatsSync,
  League,
  LeagueInput,
  ManualEvent,
  MatchLineupInput,
  MatchLineupsResponse,
  PandascoreExclusion,
  PandascoreExclusionKind,
  PlayerAwardType,
  StatsImport,
  StatsPlayerAccounts,
  StatsPlayerLinkInput,
  StatsPlayerLinkResult,
  TournamentAwardListItem,
  TournamentDetail,
  TournamentListItem,
  TournamentMatchListItem,
  TournamentPrizes,
  TournamentFormat,
  TournamentStatsGame,
} from "@sarpbc/types";

export const getAllTournaments = async (query: { limit: number; offset: number }) => {
  const res = await apiFetch<{ tournaments: TournamentListItem[]; count: number }>("/tournaments", {
    query: { limit: query.limit, offset: query.offset },
  });

  return { items: res.tournaments, total: res.count };
};

export const getTournamentById = async (id: string) =>
  await unwrap(apiFetch<{ tournament: TournamentDetail }>(`/tournaments/${id}`), "tournament");

export const syncTournament = async (tournamentId: string) => {
  await apiFetch(`/tournaments/${tournamentId}/sync`, { method: "POST" });
};

export const getTournamentMatches = async (tournamentId: string) =>
  await unwrap(
    apiFetch<{ matches: TournamentMatchListItem[] }>(`/tournaments/${tournamentId}/matches`),
    "matches",
  );

export const enableTournamentPickems = async (tournamentId: string) => {
  await apiFetch(`/tournaments/${tournamentId}/enable-pickems`, {
    body: { enabled: true },
    method: "POST",
  });
};

export const syncTournamentAdditions = async () => {
  await apiFetch("/tournaments/sync/additions", { method: "POST" });
};

export const getTournamentsWithoutMatches = async () =>
  await unwrap(
    apiFetch<{ tournaments: { id: string; name: string }[] }>("/tournaments/without-matches"),
    "tournaments",
  );

export const setMatchWinner = async (matchId: string, winnerId: string) => {
  await apiFetch(`/tournaments/matches/${matchId}/winner`, {
    body: { winnerId },
    method: "PUT",
  });
};

export const setMatchSource = async (matchId: string, sourceUrl: string | null) => {
  await apiFetch(`/tournaments/matches/${matchId}/source`, {
    body: { sourceUrl },
    method: "PUT",
  });
};

export const setTournamentSource = async (tournamentId: string, sourceUrl: string | null) => {
  await apiFetch(`/tournaments/${tournamentId}/source`, {
    body: { sourceUrl },
    method: "PUT",
  });
};

export const setTournamentAwardSource = async (awardId: string, sourceUrl: string | null) => {
  await apiFetch(`/tournaments/awards/${awardId}/source`, {
    body: { sourceUrl },
    method: "PUT",
  });
};

export const getMatchLineups = async (matchId: string) =>
  await apiFetch<MatchLineupsResponse>(`/tournaments/matches/${matchId}/lineups`);

export const setMatchLineups = async (matchId: string, lineups: MatchLineupInput[]) =>
  await apiFetch<MatchLineupsResponse>(`/tournaments/matches/${matchId}/lineups`, {
    body: { lineups },
    method: "PUT",
  });

/** A manual league can share its name with a synced one, so synced options say where they come from. */
export const leagueOptions = (leagues: League[], pandascoreLabel: string) =>
  leagues.map((league) => ({
    label: league.pandascoreId === null ? league.name : `${league.name} · ${pandascoreLabel}`,
    value: league.id,
  }));

export interface ManualTournamentInput {
  name: string;
  eventId?: string;
  slug?: string;
  tier?: string | null;
  leagueId?: string | null;
  beginAt?: string | null;
  endAt?: string | null;
  imageUrl?: string | null;
  format?: TournamentFormat;
  teamIds?: string[];
  playerParticipants?: string[][];
  rosters?: { teamId: string; playerIds: string[]; sourceUrl?: string | null }[];
  hasBracket?: boolean;
}

export const getTournamentLeagues = async () =>
  await unwrap(apiFetch<{ leagues: League[] }>("/tournaments/leagues"), "leagues");

export const createLeague = async (body: LeagueInput) =>
  await unwrap(
    apiFetch<{ league: League }>("/tournaments/leagues", {
      body,
      method: "POST",
    }),
    "league",
  );

export const updateLeague = async (id: string, body: LeagueInput) =>
  await unwrap(
    apiFetch<{ league: League }>(`/tournaments/leagues/${id}`, {
      body,
      method: "PATCH",
    }),
    "league",
  );

export const setLeagueSource = async (leagueId: string, sourceUrl: string | null) => {
  await apiFetch(`/tournaments/leagues/${leagueId}/source`, {
    body: { sourceUrl },
    method: "PUT",
  });
};

export const getManualEvents = async () =>
  await unwrap(apiFetch<{ events: ManualEvent[] }>("/events/manual"), "events");

export const getManualEvent = async (id: string) =>
  await unwrap(apiFetch<{ event: ManualEvent }>(`/events/manual/${id}`), "event");

export const createEvent = async (body: EventInput) =>
  await unwrap(apiFetch<{ event: ManualEvent }>("/events", { body, method: "POST" }), "event");

export const updateEvent = async (id: string, body: EventInput) =>
  await unwrap(
    apiFetch<{ event: ManualEvent }>(`/events/${id}`, { body, method: "PATCH" }),
    "event",
  );

export const setEventSource = async (id: string, sourceUrl: string | null) =>
  await unwrap(
    apiFetch<{ event: ManualEvent }>(`/events/${id}/source`, {
      body: { sourceUrl },
      method: "PUT",
    }),
    "event",
  );

export const deleteEvent = async (id: string) => {
  await apiFetch(`/events/${id}`, { method: "DELETE" });
};

export const deleteTournament = async (id: string) => {
  await apiFetch(`/tournaments/${id}`, { method: "DELETE" });
};

export const getEventDeletionSummary = async (id: string) =>
  await apiFetch<CompetitionDeletionPreview>(`/events/${id}/deletion-summary`);

export const getTournamentDeletionSummary = async (id: string) =>
  await apiFetch<CompetitionDeletionPreview>(`/tournaments/${id}/deletion-summary`);

export const getPandascoreExclusions = async () =>
  await unwrap(
    apiFetch<{ exclusions: PandascoreExclusion[] }>("/pandascore-exclusions"),
    "exclusions",
  );

export const liftPandascoreExclusion = async (
  kind: PandascoreExclusionKind,
  pandascoreId: number,
) => {
  await apiFetch(`/pandascore-exclusions/${kind}/${pandascoreId}`, { method: "DELETE" });
};

export const createTournament = async (body: ManualTournamentInput) =>
  await unwrap(
    apiFetch<{ tournament: TournamentDetail }>("/tournaments", {
      body,
      method: "POST",
    }),
    "tournament",
  );

export const updateTournament = async (
  id: string,
  body: Partial<ManualTournamentInput> & { sourceUrl?: string },
) =>
  await unwrap(
    apiFetch<{ tournament: TournamentDetail }>(`/tournaments/${id}`, {
      body,
      method: "PATCH",
    }),
    "tournament",
  );

export const getTournamentAwards = async (tournamentId: string) =>
  await unwrap(
    apiFetch<{ awards: TournamentAwardListItem[] }>(`/tournaments/${tournamentId}/awards`),
    "awards",
  );

export const createTournamentAward = async (
  tournamentId: string,
  payload: {
    participantId: string;
    playerId: string;
    awardType: PlayerAwardType;
    sourceUrl: string | null;
  },
) =>
  await unwrap(
    apiFetch<{ award: TournamentAwardListItem }>(`/tournaments/${tournamentId}/awards`, {
      body: payload,
      method: "POST",
    }),
    "award",
  );

export const deleteTournamentAward = async (tournamentId: string, awardId: string) => {
  await apiFetch(`/tournaments/${tournamentId}/awards/${awardId}`, { method: "DELETE" });
};

export interface TournamentPrizeInput {
  placement: number;
  amount: number;
  currency: string;
  teamId: string;
  playerIds: string[];
  sourceUrl: string | null;
}

export const getTournamentPrizes = async (tournamentId: string) =>
  await apiFetch<TournamentPrizes>(`/tournaments/${tournamentId}/prizes`);

export const setTournamentPrizes = async (tournamentId: string, prizes: TournamentPrizeInput[]) =>
  await apiFetch<TournamentPrizes>(`/tournaments/${tournamentId}/prizes`, {
    body: { prizes },
    method: "PUT",
  });

export const getEventStatsSync = async (eventId: string) =>
  await apiFetch<EventStatsSync>(`/events/${eventId}/stats-imports`);

export const setEventStatsGroup = async (eventId: string, group: string | null) =>
  await apiFetch<EventStatsSync>(`/events/${eventId}/stats-group`, {
    body: { group },
    method: "PUT",
  });

export const requestEventStatsImport = async (eventId: string) =>
  await apiFetch<StatsImport>(`/events/${eventId}/stats-imports`, { method: "POST" });

export const getEventReplayAnalysis = async (eventId: string) =>
  await apiFetch<EventReplayAnalysis>(`/events/${eventId}/replay-analysis`);

export const queueEventReplayAnalysis = async (eventId: string, reanalyse: boolean) =>
  await apiFetch<EventReplayAnalysis>(`/events/${eventId}/replay-analysis`, {
    body: { reanalyse },
    method: "POST",
  });

export const getStatsPlayerAccounts = async (tournamentId: string) =>
  await apiFetch<StatsPlayerAccounts>(`/tournaments/${tournamentId}/stats-players`);

export const getTournamentStatsGames = async (tournamentId: string) =>
  await unwrap(
    apiFetch<{ games: TournamentStatsGame[] }>(`/tournaments/${tournamentId}/stats-games`),
    "games",
  );

export const attachStatsReplay = async (tournamentId: string, body: AttachReplayInput) =>
  await apiFetch<TournamentStatsGame>(`/tournaments/${tournamentId}/stats-games`, {
    body,
    method: "POST",
  });

export const removeStatsGame = async (tournamentId: string, matchId: string, number: number) =>
  await apiFetch<TournamentStatsGame>(
    `/tournaments/${tournamentId}/stats-games/${matchId}/${number}`,
    { method: "DELETE" },
  );

export const appendStatsReplay = async (
  tournamentId: string,
  matchId: string,
  number: number,
  body: AppendReplayInput,
) =>
  await apiFetch<TournamentStatsGame>(
    `/tournaments/${tournamentId}/stats-games/${matchId}/${number}/replays`,
    { body, method: "POST" },
  );

export const removeStatsReplay = async (
  tournamentId: string,
  matchId: string,
  number: number,
  replayId: string,
) =>
  await apiFetch<TournamentStatsGame>(
    `/tournaments/${tournamentId}/stats-games/${matchId}/${number}/replays/${replayId}`,
    { method: "DELETE" },
  );

export const linkStatsPlayer = async (tournamentId: string, body: StatsPlayerLinkInput) =>
  await apiFetch<StatsPlayerLinkResult>(`/tournaments/${tournamentId}/stats-players/link`, {
    body,
    method: "PUT",
  });
