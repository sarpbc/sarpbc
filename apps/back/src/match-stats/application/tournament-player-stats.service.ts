import { OVERALL_STATS_MIN_GAMES } from "@sarpbc/types";
import type {
  DataSource,
  StatsGrouping,
  StatsPeriod,
  TournamentPlayerStatsResponse,
} from "@sarpbc/types";
import { isRedistributable } from "../../common/domain/data-source";
import { playerStatsResponse } from "../domain/player-stats";
import { statsRange } from "../domain/stats-period";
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

  async overall(period: StatsPeriod, by: StatsGrouping) {
    return playerStatsResponse(
      await this.games.playerStats({
        kind: "redistributable",
        minGames: { count: OVERALL_STATS_MIN_GAMES, per: by },
        range: statsRange(period, this.now()),
      }),
      by,
    ) satisfies TournamentPlayerStatsResponse;
  }
}
