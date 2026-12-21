import type { ProfileEarnings, ProfileMatchListItem, Team, TeamContract } from "@sarpbc/types";
import type { Tournament } from "~/types/tournament";

export const getTeamFromSlug = async (slug: string) => {
  const { team } = await apiFetch<{ team: Team | null }>(`/team/slug/${slug}`);

  return team;
};

/** `start` filters by first letter, `search` by name. */
export const getAllTeams = async ({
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
  const res = await apiFetch<{ teams: Team[]; count: number }>(`/team`, {
    query: { limit, name: search, offset: offset > 0 ? offset : undefined, start },
  });

  return { teams: res.teams, total: res.count };
};

export const getTeamContracts = async (teamId: string) => {
  const { contracts } = await apiFetch<{ contracts: TeamContract[] }>(`/team/${teamId}/contract`);

  return contracts;
};

export const getTeamTrophies = async (teamId: string) => {
  const { trophies } = await apiFetch<{ trophies: Tournament[] }>(`/team/${teamId}/trophies`);

  return trophies;
};

export const getTeamEarnings = async (teamId: string) => {
  const { earnings } = await apiFetch<{ earnings: ProfileEarnings }>(`/team/${teamId}/earnings`);

  return earnings;
};

export const getTeamTournaments = async (teamId: string) => {
  const { tournaments } = await apiFetch<{ tournaments: Tournament[] }>(
    `/team/${teamId}/tournaments`,
  );

  return tournaments;
};

export const getTeamMatches = async (teamId: string) => {
  const { matches } = await apiFetch<{ matches: ProfileMatchListItem[] }>(
    `/tournaments/matches/team/${teamId}`,
  );

  return matches;
};
