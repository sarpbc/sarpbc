import type { ContractRole, Player, PlayerContract } from "@sarpbc/types";

export interface CreatePlayerDto {
  name: string;
  firstName?: string;
  lastName?: string;
  nationality?: string;
  birthday?: string;
  imageUrl?: string;
}

export interface UpdatePlayerDto {
  name?: string;
  firstName?: string;
  lastName?: string;
  nationality?: string;
  birthday?: string;
  imageUrl?: string;
  sourceUrl?: string | null;
}

interface CreatePlayerContractDto {
  teamId: string;
  role: ContractRole;
  startDate: string;
  endDate?: string | null;
}

interface UpdatePlayerContractDto {
  teamId?: string;
  role?: ContractRole;
  startDate?: string;
  endDate?: string | null;
}

export const getAllPlayers = async (query: { limit: number; offset: number }) => {
  const res = await apiFetch<{ players: Player[]; count: number }>("/player", {
    query: { limit: query.limit, offset: query.offset },
  });

  return { items: res.players, total: res.count };
};

export const getPlayerById = async (id: string) => {
  const res = await apiFetch<{ player: Player | null }>(`/player/${id}`);

  if (!res.player) {
    throw createError({ data: { message: "Player not found" }, statusCode: 404 });
  }

  return res.player;
};

export const createPlayer = async (body: CreatePlayerDto) =>
  await unwrap(apiFetch<{ player: Player }>("/player", { body, method: "POST" }), "player");

export const updatePlayer = async (id: string, body: UpdatePlayerDto) =>
  await unwrap(apiFetch<{ player: Player }>(`/player/${id}`, { body, method: "PATCH" }), "player");

export const deletePlayer = async (id: string) => {
  await apiFetch(`/player/${id}`, { method: "DELETE" });
};

export const getPlayerContracts = async (playerId: string) =>
  await unwrap(
    apiFetch<{ contracts: PlayerContract[] }>(`/player/${playerId}/contract`),
    "contracts",
  );

export const createPlayerContract = async (playerId: string, body: CreatePlayerContractDto) =>
  await unwrap(
    apiFetch<{ contract: PlayerContract }>(`/player/${playerId}/contract`, {
      body,
      method: "POST",
    }),
    "contract",
  );

export const updatePlayerContract = async (
  playerId: string,
  contractId: string,
  body: UpdatePlayerContractDto,
) =>
  await unwrap(
    apiFetch<{ contract: PlayerContract }>(`/player/${playerId}/contract/${contractId}`, {
      body,
      method: "PATCH",
    }),
    "contract",
  );

export const deletePlayerContract = async (playerId: string, contractId: string) => {
  await apiFetch(`/player/${playerId}/contract/${contractId}`, { method: "DELETE" });
};
