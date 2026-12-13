export const BRACKET_MATCH_WIDTH = 160;
export const BRACKET_MATCH_HEIGHT = 46;
export const BRACKET_COLUMN_GAP = 28;
export const BRACKET_VERTICAL_GAP = 8;

/** Half a match block so stacked rows share a midpoint with connectors. */
export const BRACKET_ROW_STEP = (BRACKET_MATCH_HEIGHT + BRACKET_VERTICAL_GAP) / 2;

export const bracketMatchLeft = (column: number) =>
  column * (BRACKET_MATCH_WIDTH + BRACKET_COLUMN_GAP);

export const bracketMatchTop = (row: number) => row * BRACKET_ROW_STEP;

export const bracketMatchCenterY = (row: number) => bracketMatchTop(row) + BRACKET_MATCH_HEIGHT / 2;
