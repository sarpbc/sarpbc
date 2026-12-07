import type { PlayerCareerStats, StatsPeriod } from "@sarpbc/types";
import { playerCareerStats } from "../domain/player-stats";
import { statsRange } from "../domain/stats-period";
import type { GameStatsStore } from "./ports";

export class PlayerCareerStatsService {
  constructor(
    private readonly games: Pick<GameStatsStore, "playerEvents">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async forPlayer(playerId: string, period: StatsPeriod) {
    return playerCareerStats(
      await this.games.playerEvents(playerId, statsRange(period, this.now())),
    ) satisfies PlayerCareerStats;
  }
}
