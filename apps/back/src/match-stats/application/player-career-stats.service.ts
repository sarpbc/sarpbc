import type { PlayerCareerStats } from "@sarpbc/types";
import { playerCareerStats } from "../domain/player-stats";
import type { GameStatsStore } from "./ports";

export class PlayerCareerStatsService {
  constructor(private readonly games: Pick<GameStatsStore, "playerEvents">) {}

  async forPlayer(playerId: string) {
    return playerCareerStats(await this.games.playerEvents(playerId)) satisfies PlayerCareerStats;
  }
}
