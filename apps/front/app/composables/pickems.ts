import { getAllTournaments } from "~/composables/tournaments";
import { isPickemTournamentActive } from "~/utils/pickems";

export interface UserPickemPick {
  match: string;
  pickedParticipant: string;
  points: number | null;
  scored: boolean;
}

export interface PickemLeaderboardEntry {
  userId: string;
  userName: string;
  points: number;
}

export interface PickemPersonalRanking {
  rank: number | null;
  total: number;
  points: number;
}

export const getActivePickemTournament = async () => {
  const { tournaments } = await getAllTournaments({ activeOnly: true, limit: 1, pickems: true });

  return tournaments.find(isPickemTournamentActive) ?? null;
};

export const getUserPickemsForTournament = async (tournamentId: string) => {
  const { picks } = await apiFetch<{ picks: UserPickemPick[] }>(
    `/pickem/tournament/${tournamentId}/user/picks`,
  );

  return picks;
};

export const updatePickemForMatch = async (matchId: string, pickedParticipantId: string) => {
  await apiFetch(`/pickem/match/${matchId}/pick`, {
    body: { pickedParticipantId },
    method: "POST",
  });
};

export const getPickemLeaderboard = async (tournamentId: string) => {
  const { leaderboard } = await apiFetch<{ leaderboard: PickemLeaderboardEntry[] }>(
    `/pickem/tournament/${tournamentId}/leaderboard`,
  );

  return leaderboard;
};

export const getPickemPersonalRanking = async (tournamentId: string) =>
  await apiFetch<PickemPersonalRanking>(`/pickem/tournament/${tournamentId}/me`);
