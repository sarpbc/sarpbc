import { HEATMAP_COLUMNS, HEATMAP_ROWS } from "@sarpbc/types";
import type { Heatmap } from "@sarpbc/types";
import type { StatsSelection } from "./stats-period";

export const HEATMAP_CELLS = HEATMAP_COLUMNS * HEATMAP_ROWS;

export interface HeatmapPart {
  secondsPlayed: number;
  cells: number[];
}

export type HeatmapScope =
  | { kind: "stage"; id: string }
  | { kind: "event"; id: string }
  | { kind: "career"; selection: StatsSelection };

export const sumHeatmaps = (parts: readonly HeatmapPart[]) => {
  const cells = Array.from({ length: HEATMAP_CELLS }, () => 0);
  let seconds = 0;

  for (const part of parts) {
    seconds += part.secondsPlayed;

    for (const [index, value] of part.cells.entries()) {
      cells[index] = (cells[index] ?? 0) + value;
    }
  }

  return { cells, seconds: Math.round(seconds) } satisfies Heatmap;
};
