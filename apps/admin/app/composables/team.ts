import type { ContractRole, Team, TeamAlias, TeamAliasInput, TeamContract } from "@sarpbc/types";
import { MAX_PAGE_SIZE } from "@sarpbc/utils";

export interface CreateTeamDto {
  name: string;
  location?: string;
  imageUrl?: string;
}

export interface UpdateTeamDto {
  name?: string;
  location?: string;
  imageUrl?: string;
  national?: boolean;
  sourceUrl?: string | null;
}

interface TeamContractDto {
  playerId: string;
  role: ContractRole;
  startDate: string;
  endDate?: string | null;
}

export const getAllTeams = async (query: { limit: number; offset: number }) => {
  const res = await apiFetch<{ teams: Team[]; count: number }>("/team", {
    query: { limit: query.limit, offset: query.offset },
  });

  return { items: res.teams, total: res.count };
};

export const getEveryTeam = async () => {
  const first = await getAllTeams({ limit: MAX_PAGE_SIZE, offset: 0 });
  const remainingPages = Math.max(Math.ceil(first.total / MAX_PAGE_SIZE) - 1, 0);

  const rest = await Promise.all(
    Array.from(
      { length: remainingPages },
      async (_, index) =>
        await getAllTeams({ limit: MAX_PAGE_SIZE, offset: (index + 1) * MAX_PAGE_SIZE }),
    ),
  );

  return [first, ...rest].flatMap(({ items }) => items);
};

export const getTeamById = async (id: string) => {
  const res = await apiFetch<{ team: Team | null }>(`/team/${id}`);

  if (!res.team) {
    throw createError({ data: { message: "Team not found" }, statusCode: 404 });
  }

  return res.team;
};

export const createTeam = async (body: CreateTeamDto) =>
  await unwrap(apiFetch<{ team: Team }>("/team", { body, method: "POST" }), "team");

export const updateTeam = async (id: string, body: UpdateTeamDto) =>
  await unwrap(apiFetch<{ team: Team }>(`/team/${id}`, { body, method: "PATCH" }), "team");

export const deleteTeam = async (id: string) => {
  await apiFetch(`/team/${id}`, { method: "DELETE" });
};

export const syncTeamFromPandascore = async () => {
  await apiFetch("/team/sync", { method: "POST" });
};

export const getTeamContracts = async (teamId: string) =>
  await unwrap(apiFetch<{ contracts: TeamContract[] }>(`/team/${teamId}/contract`), "contracts");

export const createTeamContract = async (teamId: string, body: TeamContractDto) =>
  await unwrap(
    apiFetch<{ contract: TeamContract }>(`/team/${teamId}/contract`, {
      body,
      method: "POST",
    }),
    "contract",
  );

export const updateTeamContract = async (
  teamId: string,
  contractId: string,
  body: Partial<TeamContractDto>,
) =>
  await unwrap(
    apiFetch<{ contract: TeamContract }>(`/team/${teamId}/contract/${contractId}`, {
      body,
      method: "PATCH",
    }),
    "contract",
  );

export const deleteTeamContract = async (teamId: string, contractId: string) => {
  await apiFetch(`/team/${teamId}/contract/${contractId}`, { method: "DELETE" });
};

export const addTeamAlias = async (teamId: string, body: TeamAliasInput) =>
  await unwrap(
    apiFetch<{ alias: TeamAlias }>(`/team/${teamId}/aliases`, {
      body,
      method: "POST",
    }),
    "alias",
  );

export const updateTeamAlias = async (teamId: string, aliasId: string, body: TeamAliasInput) =>
  await unwrap(
    apiFetch<{ alias: TeamAlias }>(`/team/${teamId}/aliases/${aliasId}`, {
      body,
      method: "PUT",
    }),
    "alias",
  );

export const deleteTeamAlias = async (teamId: string, aliasId: string) => {
  await apiFetch(`/team/${teamId}/aliases/${aliasId}`, { method: "DELETE" });
};
