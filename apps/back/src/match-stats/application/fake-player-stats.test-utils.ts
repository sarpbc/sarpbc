import type { PlayerTally, StatsScope } from "../domain/player-stats";
import { emptyRatingInputs } from "../domain/rating";
import type { GameStatsStore } from "./ports";

export const fakePlayerStats = (tally: Omit<PlayerTally, "games" | "lastPlayedAt" | "rating">) => {
  const scopes: StatsScope[] = [];

  const playerStats: GameStatsStore["playerStats"] = async (scope) => {
    scopes.push(scope);

    const ids = scope.kind === "tournaments" ? scope.ids : [];

    return {
      games: ids.length,
      tallies: ids.map(() => ({
        ...tally,
        games: 1,
        lastPlayedAt: null,
        rating: emptyRatingInputs(),
      })),
      unlinkedAccounts: 0,
    };
  };

  return { playerStats, scopes };
};
