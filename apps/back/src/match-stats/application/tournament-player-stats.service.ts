import type { DataSource, StatsFilter, TournamentPlayerStatsResponse } from "@sarpbc/types";
import { isRedistributable } from "../../common/domain/data-source";
import { playerStatsResponse } from "../domain/player-stats";
import type { StatsMinGames } from "../domain/player-stats";
import { statsSelection } from "../domain/stats-period";
import type { GameStatsStore } from "./ports";

export interface StatsStage {
  id: string;
  source: DataSource;
}

const NO_STATS = { games: 0, tallies: [], unlinkedAccounts: 0 };

export class TournamentPlayerStatsService {
  constructor(
    private readonly games: Pick<GameStatsStore, "playerStats">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async forStages(stages: readonly StatsStage[]) {
    const ids = stages.flatMap(({ id, source }) => (isRedistributable(source) ? [id] : []));

    return playerStatsResponse(
      ids.length === 0 ? NO_STATS : await this.games.playerStats({ ids, kind: "tournaments" }),
      "team",
    ) satisfies TournamentPlayerStatsResponse;
  }

  async overall(filter: StatsFilter, minGames: StatsMinGames) {
    return playerStatsResponse(
      await this.games.playerStats({
        kind: "redistributable",
        minGames,
        selection: statsSelection(filter, this.now()),
      }),
      minGames.per,
    ) satisfies TournamentPlayerStatsResponse;
  }
}
