import { HEATMAP_COLUMNS, HEATMAP_ROWS } from "@sarpbc/types";
import type { Heatmap } from "@sarpbc/types";
import type { StatsSelection } from "./stats-period";

export const HEATMAP_CELLS = HEATMAP_COLUMNS * HEATMAP_ROWS;

/** Tenths of a second of live play per cell. */
export interface HeatmapPart {
  cells: number[];
}

export type HeatmapScope =
  | { kind: "stage"; id: string }
  | { kind: "event"; id: string }
  | { kind: "career"; selection: StatsSelection };

export const sumHeatmaps = (parts: readonly HeatmapPart[]) => {
  const cells = Array.from({ length: HEATMAP_CELLS }, () => 0);

  for (const part of parts) {
    for (const [index, value] of part.cells.entries()) {
      cells[index] = (cells[index] ?? 0) + value;
    }
  }

  const tenths = cells.reduce((sum, value) => sum + value, 0);

  return { cells, seconds: Math.round(tenths / 10) } satisfies Heatmap;
};
