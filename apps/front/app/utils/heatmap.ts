import { HEATMAP_COLUMNS, HEATMAP_ROWS } from "@sarpbc/types";
import type { Heatmap, StatsFilter } from "@sarpbc/types";

/** The games a player heatmap covers: one stage, one event, or the career under a filter. */
export type PlayerHeatmapScope = { stage: string } | { event: string } | { filter: StatsFilter };

export const heatmapScopeKey = (scope: PlayerHeatmapScope) => {
  if ("stage" in scope) {
    return `stage-${scope.stage}`;
  }

  return "event" in scope ? `event-${scope.event}` : `career-${statsFilterKey(scope.filter)}`;
};

export const heatmapScopeQuery = (scope: PlayerHeatmapScope) => {
  if ("stage" in scope) {
    return { stage: scope.stage };
  }

  return "event" in scope ? { event: scope.event } : statsFilterQuery(scope.filter);
};

export const sumHeatmaps = (heatmaps: readonly Heatmap[]) => {
  const cells = Array.from({ length: HEATMAP_COLUMNS * HEATMAP_ROWS }, () => 0);
  let seconds = 0;

  for (const heatmap of heatmaps) {
    seconds += heatmap.seconds;

    for (const [index, value] of heatmap.cells.entries()) {
      cells[index] = (cells[index] ?? 0) + value;
    }
  }

  return { cells, seconds } satisfies Heatmap;
};

type Rgb = readonly [number, number, number];

export const HEATMAP_PALETTES = {
  brand: [
    [30, 58, 138],
    [59, 130, 246],
    [147, 197, 253],
    [255, 255, 255],
  ],
  football: [
    [0, 64, 255],
    [0, 220, 255],
    [0, 230, 80],
    [255, 235, 0],
    [255, 30, 0],
  ],
  heat: [
    [34, 197, 94],
    [234, 179, 8],
    [239, 68, 68],
  ],
} as const satisfies Record<string, readonly Rgb[]>;

export type HeatmapPalette = keyof typeof HEATMAP_PALETTES;

/** How a heatmap turns seconds per cell into colour. */
export interface HeatmapStyle {
  palette: HeatmapPalette;
  smoothing: number;
  blur: number;
  noiseFloor: number;
  peakQuantile: number;
  minOpacity: number;
  maxOpacity: number;
  gamma: number;
}

export const DEFAULT_HEATMAP_STYLE: HeatmapStyle = {
  blur: 0.35,
  gamma: 1,
  maxOpacity: 1,
  minOpacity: 0.1,
  noiseFloor: 0.25,
  palette: "brand",
  peakQuantile: 0.99,
  smoothing: 1.5,
};

const smoothCells = (cells: readonly number[], sigma: number) => {
  if (sigma <= 0) {
    return [...cells];
  }

  const radius = Math.ceil(sigma * 2);

  const kernel = Array.from({ length: radius * 2 + 1 }, (_, offset) =>
    Math.exp(-((offset - radius) ** 2) / (2 * sigma ** 2)),
  );

  const pass = (source: readonly number[], horizontal: boolean) =>
    source.map((_, index) => {
      const row = Math.floor(index / HEATMAP_COLUMNS);
      const column = index % HEATMAP_COLUMNS;
      let sum = 0;
      let weight = 0;

      for (const [offset, factor] of kernel.entries()) {
        const shift = offset - radius;
        const r = horizontal ? row : row + shift;
        const c = horizontal ? column + shift : column;

        if (r >= 0 && r < HEATMAP_ROWS && c >= 0 && c < HEATMAP_COLUMNS) {
          sum += (source[r * HEATMAP_COLUMNS + c] ?? 0) * factor;
          weight += factor;
        }
      }

      return weight === 0 ? 0 : sum / weight;
    });

  return pass(pass(cells, true), false);
};

const PIXELS_PER_CELL = 12;
const EDGE_FADE = 0.15;

const paletteColour = (palette: HeatmapPalette, level: number) => {
  const stops: readonly Rgb[] = HEATMAP_PALETTES[palette];
  const position = level * (stops.length - 1);
  const segment = Math.min(stops.length - 2, Math.floor(position));
  const mix = position - segment;
  const from = stops[segment] ?? [0, 0, 0];
  const to = stops[segment + 1] ?? from;

  return from.map((channel, index) => channel + ((to[index] ?? channel) - channel) * mix);
};

const smoothstep = (value: number) => {
  const clamped = Math.min(1, Math.max(0, value));

  return clamped * clamped * (3 - 2 * clamped);
};

/**
 * Renders a heatmap as a PNG data URL lying horizontally, the player's own goal on the left.
 * Browser only.
 */
export const heatmapImage = (cells: readonly number[], style: HeatmapStyle) => {
  const smoothed = smoothCells(cells, style.smoothing);
  const visited = smoothed.filter((value) => value > 0).toSorted((a, b) => a - b);
  const peak = visited[Math.floor((visited.length - 1) * style.peakQuantile)] ?? 0;

  if (peak === 0) {
    return null;
  }

  const intensity = (row: number, column: number) => {
    const r = Math.min(HEATMAP_ROWS - 1, Math.max(0, row));
    const c = Math.min(HEATMAP_COLUMNS - 1, Math.max(0, column));

    return Math.min(1, (smoothed[r * HEATMAP_COLUMNS + c] ?? 0) / peak);
  };

  const width = HEATMAP_ROWS * PIXELS_PER_CELL;
  const height = HEATMAP_COLUMNS * PIXELS_PER_CELL;
  const canvas = document.createElement("canvas");

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    return null;
  }

  const image = context.createImageData(width, height);

  for (let y = 0; y < height; y += 1) {
    const column = (y + 0.5) / PIXELS_PER_CELL - 0.5;
    const c0 = Math.floor(column);
    const cy = column - c0;

    for (let x = 0; x < width; x += 1) {
      const row = HEATMAP_ROWS - 1 - ((x + 0.5) / PIXELS_PER_CELL - 0.5);
      const r0 = Math.floor(row);
      const rx = row - r0;

      const value =
        (intensity(r0, c0) * (1 - rx) + intensity(r0 + 1, c0) * rx) * (1 - cy) +
        (intensity(r0, c0 + 1) * (1 - rx) + intensity(r0 + 1, c0 + 1) * rx) * cy;

      const level = Math.max(
        0,
        (value ** style.gamma - style.noiseFloor) / (1 - style.noiseFloor || 1),
      );

      const [red = 0, green = 0, blue = 0] = paletteColour(style.palette, level);

      const alpha =
        (style.minOpacity + (style.maxOpacity - style.minOpacity) * level) *
        smoothstep(level / EDGE_FADE);

      const offset = (y * width + x) * 4;

      image.data[offset] = red;
      image.data[offset + 1] = green;
      image.data[offset + 2] = blue;
      image.data[offset + 3] = Math.round(alpha * 255);
    }
  }

  context.putImageData(image, 0, 0);

  return canvas.toDataURL();
};
