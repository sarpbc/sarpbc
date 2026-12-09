import type { PlayerCareerStats, StatsFilter } from "@sarpbc/types";
import { playerCareerStats } from "../domain/player-stats";
import { statsSelection } from "../domain/stats-period";
import type { GameStatsStore } from "./ports";

export class PlayerCareerStatsService {
  constructor(
    private readonly games: Pick<GameStatsStore, "playerEvents">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async forPlayer(playerId: string, filter: StatsFilter) {
    return playerCareerStats(
      await this.games.playerEvents(playerId, statsSelection(filter, this.now())),
    ) satisfies PlayerCareerStats;
  }
}
