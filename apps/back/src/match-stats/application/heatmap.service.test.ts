import { describe, expect, it } from "vitest";
import { HEATMAP_CELLS } from "../domain/heatmap";
import type { HeatmapScope } from "../domain/heatmap";
import { HeatmapService } from "./heatmap.service";
import type { MatchHeatmapRow, PlayerHeatmapRow } from "./ports";

const cells = (cell: number, value: number) =>
  Array.from({ length: HEATMAP_CELLS }, (_, index) => (index === cell ? value : 0));

const kaydop = { id: "p-kaydop", name: "Kaydop", slug: "kaydop" };

const row = (overrides: Partial<MatchHeatmapRow>) =>
  ({
    cells: cells(0, 10),
    gameNumber: 1,
    name: "Kaydop",
    platform: "steam",
    platformId: "1",
    player: kaydop,
    side: "blue",
    ...overrides,
  }) satisfies MatchHeatmapRow;

const serviceWith = (match: MatchHeatmapRow[], player: PlayerHeatmapRow[]) => {
  const scopes: HeatmapScope[] = [];

  const service = new HeatmapService(
    {
      matchHeatmaps: async () => match,
      playerHeatmaps: async (_playerId, scope) => {
        scopes.push(scope);

        return player;
      },
    },
    () => new Date("2026-12-10T12:00:00Z"),
  );

  return { scopes, service };
};

describe(HeatmapService, () => {
  it("sums the replays of a game per account and keeps games apart", async () => {
    const { service } = serviceWith(
      [
        row({ cells: cells(0, 1000) }),
        row({ cells: cells(0, 500) }),
        row({ name: "zen", platformId: "2", player: null, side: "orange" }),
        row({ cells: cells(3, 7), gameNumber: 2 }),
      ],
      [],
    );

    const { games } = await service.forMatch("match-1");

    expect(games.map(({ number }) => number)).toStrictEqual([1, 2]);
    expect(games[0]?.players.map(({ name, side }) => [name, side])).toStrictEqual([
      ["Kaydop", "blue"],
      ["zen", "orange"],
    ]);
    expect(games[0]?.players[0]?.heatmap.seconds).toBe(150);
    expect(games[0]?.players[0]?.heatmap.cells[0]).toBe(1500);
    expect(games[1]?.players[0]?.heatmap.cells[3]).toBe(7);
  });

  it("counts distinct games of the scope", async () => {
    const analysed = serviceWith(
      [],
      [
        { cells: cells(1, 400), gameId: "g1" },
        { cells: cells(1, 600), gameId: "g1" },
        { cells: cells(2, 3200), gameId: "g2" },
      ],
    );

    const heatmap = await analysed.service.forPlayer("p-kaydop", { id: "stage-1", kind: "stage" });

    expect(heatmap.games).toBe(2);
    expect(heatmap.heatmap?.seconds).toBe(420);
    expect(heatmap.heatmap?.cells[1]).toBe(1000);
    expect(analysed.scopes).toStrictEqual([{ id: "stage-1", kind: "stage" }]);
  });

  it("has no heatmap without analysed rows", async () => {
    const empty = serviceWith([], []);

    await expect(
      empty.service.forPlayer("p-kaydop", {
        filter: {
          format: null,
          opponent: null,
          period: 2026,
          since: null,
          team: null,
          until: null,
          venue: null,
        },
        kind: "career",
      }),
    ).resolves.toStrictEqual({ games: 0, heatmap: null });
    expect(empty.scopes[0]?.kind).toBe("career");
  });
});
