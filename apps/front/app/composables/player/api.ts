import type { Tournament } from "~/types/tournament";
import type {
  Player,
  PlayerComparison,
  PlayerCareerStats,
  PlayerContract,
  PlayerProfileAward,
  PlayerStandIn,
  ProfileEarnings,
  ProfileMatchListItem,
  StatsEra,
  StatsFilter,
} from "@sarpbc/types";

export const getPlayerFromSlug = async (slug: string) => {
  const { player } = await apiFetch<{ player?: Player }>(`/player/slug/${slug}`);

  return player ?? null;
};

/** `start` filters by first letter, `search` by name. */
export const getAllPlayers = async ({
  limit,
  offset = 0,
  start,
  search,
}: {
  limit: number;
  offset?: number;
  start?: string;
  search?: string;
}) => {
  const res = await apiFetch<{ players?: Player[]; count?: number }>("/player", {
    query: { limit, name: search, offset: offset > 0 ? offset : undefined, start },
  });

  const players = res.players ?? [];

  return { players, total: res.count ?? players.length };
};

export const getPlayerOldTeams = async (playerId: string) => {
  const { contracts } = await apiFetch<{ contracts?: PlayerContract[] }>(
    `/player/${playerId}/old-teams`,
  );

  return contracts ?? [];
};

export const getPlayerContracts = async (playerId: string) => {
  const { contracts } = await apiFetch<{ contracts?: PlayerContract[] }>(
    `/player/${playerId}/contract`,
  );

  return contracts ?? [];
};

export const getPlayerStaffTournaments = async (playerId: string) => {
  const { tournaments } = await apiFetch<{ tournaments?: Tournament[] }>(
    `/player/${playerId}/staff-tournaments`,
  );

  return tournaments ?? [];
};

export const getPlayerMatches = async (playerId: string) => {
  const { matches } = await apiFetch<{ matches?: ProfileMatchListItem[] }>(
    `/player/${playerId}/matches`,
  );

  return matches ?? [];
};

export const getPlayerTrophies = async (playerId: string) => {
  const { trophies } = await apiFetch<{ trophies?: Tournament[] }>(`/player/${playerId}/trophies`);

  return trophies ?? [];
};

export interface PlayerAwards {
  awards: PlayerProfileAward[];
}

export const getPlayerAwards = async (playerId: string) => {
  const res = await apiFetch<Partial<PlayerAwards>>(`/player/${playerId}/awards`);

  return { awards: res.awards ?? [] };
};

export const getPlayerStandIns = async (playerId: string) => {
  const { standIns } = await apiFetch<{ standIns: PlayerStandIn[] }>(
    `/player/${playerId}/stand-ins`,
  );

  return standIns;
};

export const getPlayerEarnings = async (playerId: string) => {
  const { earnings } = await apiFetch<{ earnings: ProfileEarnings }>(
    `/player/${playerId}/earnings`,
  );

  return earnings;
};

export const getPlayerTournaments = async (playerId: string) => {
  const { tournaments } = await apiFetch<{ tournaments?: Tournament[] }>(
    `/player/${playerId}/tournaments`,
  );

  return tournaments ?? [];
};

export const getPlayerComparison = async (a: string, b: string, era: StatsEra | null) => {
  const { comparison } = await apiFetch<{ comparison: PlayerComparison }>("/player/compare", {
    query: { a, b, era: era ?? undefined },
  });

  return comparison;
};

export const getPlayerStats = async (playerId: string, filter: StatsFilter) =>
  await apiFetch<PlayerCareerStats>(`/player/${playerId}/stats`, {
    query: statsFilterQuery(filter),
  });
