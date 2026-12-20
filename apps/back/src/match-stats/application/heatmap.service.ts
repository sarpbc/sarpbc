import type { MatchHeatmapPlayer, MatchHeatmaps, PlayerHeatmap, StatsFilter } from "@sarpbc/types";
import { sumHeatmaps } from "../domain/heatmap";
import type { HeatmapScope } from "../domain/heatmap";
import { statsSelection } from "../domain/stats-period";
import type { GameStatsStore, MatchHeatmapRow } from "./ports";

const account = (row: MatchHeatmapRow) =>
  row.player?.id ?? `${row.platform}:${row.platformId ?? row.name}`;

const gamePlayers = (rows: readonly MatchHeatmapRow[]) => {
  const byAccount = Map.groupBy(rows, account);

  return [...byAccount.values()].flatMap((segments) => {
    const [first] = segments;

    return first === undefined
      ? []
      : [
          {
            heatmap: sumHeatmaps(segments),
            name: first.name,
            player: first.player,
            side: first.side,
          } satisfies MatchHeatmapPlayer,
        ];
  });
};

export type PlayerHeatmapRequest =
  | { kind: "stage"; id: string }
  | { kind: "event"; id: string }
  | { kind: "career"; filter: StatsFilter };

export class HeatmapService {
  constructor(
    private readonly games: Pick<GameStatsStore, "matchHeatmaps" | "playerHeatmaps">,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async forMatch(matchId: string) {
    const byGame = Map.groupBy(await this.games.matchHeatmaps(matchId), (row) => row.gameNumber);

    return {
      games: [...byGame].map(([number, rows]) => ({ number, players: gamePlayers(rows) })),
    } satisfies MatchHeatmaps;
  }

  async forPlayer(playerId: string, request: PlayerHeatmapRequest) {
    const scope: HeatmapScope =
      request.kind === "career"
        ? { kind: "career", selection: statsSelection(request.filter, this.now()) }
        : request;

    const rows = await this.games.playerHeatmaps(playerId, scope);

    return {
      games: new Set(rows.map((row) => row.gameId)).size,
      heatmap: rows.length === 0 ? null : sumHeatmaps(rows),
    } satisfies PlayerHeatmap;
  }
}
