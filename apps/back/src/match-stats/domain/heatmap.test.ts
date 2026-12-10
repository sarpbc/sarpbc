import { describe, expect, it } from "vitest";
import { HEATMAP_CELLS, sumHeatmaps } from "./heatmap";

const part = (cell: number, value: number) => {
  const cells = Array.from({ length: HEATMAP_CELLS }, () => 0);
  cells[cell] = value;

  return { cells };
};

describe(sumHeatmaps, () => {
  it("adds every cell and counts the live seconds they hold", () => {
    const heatmap = sumHeatmaps([part(0, 300), part(0, 120), part(719, 1500)]);

    expect(heatmap.seconds).toBe(192);
    expect(heatmap.cells).toHaveLength(HEATMAP_CELLS);
    expect(heatmap.cells[0]).toBe(420);
    expect(heatmap.cells[719]).toBe(1500);
    expect(heatmap.cells.slice(1, 719).every((value) => value === 0)).toBe(true);
  });

  it("returns an empty pitch without parts", () => {
    expect(sumHeatmaps([])).toStrictEqual({
      cells: Array.from({ length: HEATMAP_CELLS }, () => 0),
      seconds: 0,
    });
  });
});
