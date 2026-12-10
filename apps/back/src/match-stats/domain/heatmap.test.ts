import { describe, expect, it } from "vitest";
import { HEATMAP_CELLS, sumHeatmaps } from "./heatmap";

const part = (secondsPlayed: number, cell: number, value: number) => {
  const cells = Array.from({ length: HEATMAP_CELLS }, () => 0);
  cells[cell] = value;

  return { cells, secondsPlayed };
};

describe(sumHeatmaps, () => {
  it("adds every cell and the seconds played", () => {
    const heatmap = sumHeatmaps([part(120.4, 0, 30), part(60.3, 0, 12), part(10, 719, 5)]);

    expect(heatmap.seconds).toBe(191);
    expect(heatmap.cells).toHaveLength(HEATMAP_CELLS);
    expect(heatmap.cells[0]).toBe(42);
    expect(heatmap.cells[719]).toBe(5);
    expect(heatmap.cells.slice(1, 719).every((value) => value === 0)).toBe(true);
  });

  it("returns an empty pitch without parts", () => {
    expect(sumHeatmaps([])).toStrictEqual({
      cells: Array.from({ length: HEATMAP_CELLS }, () => 0),
      seconds: 0,
    });
  });
});
