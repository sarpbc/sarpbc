import { isNonEmptyDateInput } from "@sarpbc/utils";
import type { TournamentDetailMatch } from "@sarpbc/types";
import { getParentIds } from "./graph";

const getMatchBeginAtTime = (match: TournamentDetailMatch) => {
  if (!isNonEmptyDateInput(match.beginAt)) {
    return null;
  }

  const time = new Date(match.beginAt).getTime();

  return Number.isNaN(time) ? null : time;
};

const getMatchDayKey = (match: TournamentDetailMatch) => {
  if (!isNonEmptyDateInput(match.beginAt)) {
    return null;
  }

  const date = new Date(match.beginAt);

  return Number.isNaN(date.getTime()) ? null : date.toDateString();
};

const compressColumnIndices = (columns: Map<string, number>) => {
  const usedColumns = [...new Set(columns.values())].toSorted((a, b) => a - b);
  const columnRemap = new Map(usedColumns.map((column, index) => [column, index]));
  const compressed = new Map<string, number>();

  for (const [matchId, column] of columns) {
    compressed.set(matchId, columnRemap.get(column) ?? column);
  }

  return compressed;
};

/**
 * Columns follow match calendar order (beginAt day buckets), then are pushed right
 * so a match never appears before any of its feeder matches.
 */
export const computeChronologicalColumns = (matches: TournamentDetailMatch[]) => {
  const matchIds = new Set(matches.map((match) => match.id));
  const columns = new Map<string, number>();
  const dayOrder = new Map<string, number>();

  const sortedByBeginAt = matches.toSorted((a, b) => {
    const timeA = getMatchBeginAtTime(a);
    const timeB = getMatchBeginAtTime(b);

    if (timeA === null && timeB === null) {
      return a.id.localeCompare(b.id);
    }

    if (timeA === null) {
      return 1;
    }

    if (timeB === null) {
      return -1;
    }

    if (timeA !== timeB) {
      return timeA - timeB;
    }

    return a.id.localeCompare(b.id);
  });

  const initialColumns = new Map<string, number>();

  for (const match of sortedByBeginAt) {
    const dayKey = getMatchDayKey(match);

    if (dayKey === null) {
      continue;
    }

    const dayIndex = dayOrder.get(dayKey) ?? dayOrder.size;
    dayOrder.set(dayKey, dayIndex);
    initialColumns.set(match.id, dayIndex);
  }

  for (const match of matches) {
    const initialColumn = initialColumns.get(match.id);

    if (initialColumn !== undefined) {
      columns.set(match.id, initialColumn);
    }
  }

  let changed = true;
  let iterations = 0;

  while (changed && iterations < matches.length + 1) {
    changed = false;
    iterations += 1;

    for (const match of matches) {
      const parents = getParentIds(match, matchIds);
      let nextColumn = initialColumns.get(match.id) ?? 0;

      if (parents.length > 0) {
        const parentColumns = parents
          .map((id) => columns.get(id))
          .filter((column): column is number => column !== undefined);

        if (parentColumns.length !== parents.length) {
          continue;
        }

        nextColumn = Math.max(nextColumn, Math.max(...parentColumns) + 1);
      }

      if (columns.get(match.id) !== nextColumn) {
        columns.set(match.id, nextColumn);
        changed = true;
      }
    }
  }

  for (const match of matches) {
    if (columns.has(match.id)) {
      continue;
    }

    const parents = getParentIds(match, matchIds);

    if (parents.length === 0) {
      columns.set(match.id, 0);
      continue;
    }

    const parentColumns = parents
      .map((id) => columns.get(id))
      .filter((column): column is number => column !== undefined);

    columns.set(match.id, parentColumns.length > 0 ? Math.max(...parentColumns) + 1 : 0);
  }

  return compressColumnIndices(columns);
};

/** Columns follow the bracket graph only: a match sits one column after its latest feeder. */
export const computeGraphColumns = (matches: TournamentDetailMatch[]) => {
  const matchIds = new Set(matches.map((match) => match.id));
  const columns = new Map(matches.map((match) => [match.id, 0]));
  let changed = true;

  for (let pass = 0; changed && pass < matches.length; pass += 1) {
    changed = false;

    for (const match of matches) {
      const parentColumns = getParentIds(match, matchIds).map((id) => columns.get(id) ?? 0);
      const column = parentColumns.length > 0 ? Math.max(...parentColumns) + 1 : 0;

      if (columns.get(match.id) !== column) {
        columns.set(match.id, column);
        changed = true;
      }
    }
  }

  return columns;
};
