import type { PlayerContract, TournamentEventRef } from "@sarpbc/types";
import type { Tournament } from "~/types/tournament";

const WORLDS_LEAGUE_SLUG = "rl-rlcs-world-championship";
const MAJOR_LEAGUE_SLUG = "rl-rlcs-major";

export const WIN_CATEGORIES = ["worlds", "major", "lan", "other"] as const;

export type WinCategory = (typeof WIN_CATEGORIES)[number];

export interface ContractWin {
  category: WinCategory;
  event: TournamentEventRef;
}

const winCategory = (tournament: Tournament) => {
  const league = tournament.league?.slug;

  if (league === WORLDS_LEAGUE_SLUG) {
    return "worlds";
  }

  if (league === MAJOR_LEAGUE_SLUG) {
    return "major";
  }

  return tournament.type === "offline" ? "lan" : "other";
};

export const winnerTeamId = (tournament: Tournament) => {
  const winner = tournament.winner instanceof Object ? tournament.winner : undefined;

  return winner?.team instanceof Object ? winner.team.id : undefined;
};

export const coversTournament = (contract: PlayerContract, tournament: Tournament) => {
  if (!tournament.beginAt) {
    return false;
  }

  const beginAt = new Date(tournament.beginAt).getTime();

  return (
    new Date(contract.startDate).getTime() <= beginAt &&
    (contract.endDate === null || beginAt <= new Date(contract.endDate).getTime())
  );
};

export const contractWins = (
  contract: PlayerContract,
  contracts: readonly PlayerContract[],
  wins: readonly Tournament[],
) => {
  const sameTeam = contracts.filter(({ team }) => team.id === contract.team.id);

  const byEvent = new Map<string, ContractWin>();

  for (const tournament of wins) {
    const known = byEvent.get(tournament.event.id);

    if (
      (!known || known.category === "other") &&
      winnerTeamId(tournament) === contract.team.id &&
      (sameTeam.find((candidate) => coversTournament(candidate, tournament)) ?? sameTeam[0]) ===
        contract
    ) {
      byEvent.set(tournament.event.id, {
        category: winCategory(tournament),
        event: tournament.event,
      });
    }
  }

  return [...byEvent.values()];
};
