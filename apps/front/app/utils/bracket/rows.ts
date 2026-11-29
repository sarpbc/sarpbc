import { isNonEmptyDateInput } from "@sarpbc/utils";
import type { TournamentDetailMatch } from "@sarpbc/types";
import { getParentIds } from "./graph";

export const MIN_ROW_GAP = 2;

export const sortMatchesByBeginAt = (matches: TournamentDetailMatch[]) =>
  matches.toSorted((a, b) => {
    const dateA = isNonEmptyDateInput(a.beginAt) ? new Date(a.beginAt).getTime() : Number.NaN;
    const dateB = isNonEmptyDateInput(b.beginAt) ? new Date(b.beginAt).getTime() : Number.NaN;
    const hasDateA = !Number.isNaN(dateA);
    const hasDateB = !Number.isNaN(dateB);

    if (!hasDateA && !hasDateB) {
      return a.id.localeCompare(b.id);
    }

    if (!hasDateA) {
      return 1;
    }

    if (!hasDateB) {
      return -1;
    }

    if (dateA !== dateB) {
      return dateA - dateB;
    }

    return a.id.localeCompare(b.id);
  });

const isRowTaken = (row: number, takenRows: number[]) =>
  takenRows.some((taken) => Math.abs(taken - row) < MIN_ROW_GAP);

export const nextAvailableRow = (idealRow: number, takenRows: number[]) => {
  let row = idealRow;

  while (isRowTaken(row, takenRows)) {
    row += MIN_ROW_GAP;
  }

  return row;
};

export const assignMatchRows = (matches: TournamentDetailMatch[], columns: Map<string, number>) => {
  const matchIds = new Set(matches.map((match) => match.id));
  const usedColumns = matches.map((match) => columns.get(match.id) ?? 0);
  const firstColumn = Math.min(...usedColumns);
  const maxColumn = Math.max(...usedColumns);
  const rows = new Map<string, number>();
  const byColumn = new Map<number, TournamentDetailMatch[]>();

  for (const match of matches) {
    const column = columns.get(match.id) ?? 0;
    const columnMatches = byColumn.get(column) ?? [];
    columnMatches.push(match);
    byColumn.set(column, columnMatches);
  }

  const firstRound = sortMatchesByBeginAt(byColumn.get(firstColumn) ?? []);

  for (const [index, match] of firstRound.entries()) {
    rows.set(match.id, index * MIN_ROW_GAP);
  }

  for (let column = firstColumn + 1; column <= maxColumn; column += 1) {
    const columnMatches = sortMatchesByBeginAt(byColumn.get(column) ?? []);
    const takenRows: number[] = [];

    for (const match of columnMatches) {
      const parents = getParentIds(match, matchIds);

      const parentRows = parents
        .map((id) => rows.get(id))
        .filter((row): row is number => row !== undefined);

      let idealRow: number;

      if (parentRows.length > 0) {
        idealRow = parentRows.reduce((sum, row) => sum + row, 0) / parentRows.length;
      } else {
        const orphanMatches = columnMatches.filter(
          (candidate) => getParentIds(candidate, matchIds).length === 0,
        );

        const orphanIndex = orphanMatches.indexOf(match);
        const maxRow = Math.max(0, ...rows.values());
        idealRow = maxRow + MIN_ROW_GAP + orphanIndex * MIN_ROW_GAP;
      }

      const row = nextAvailableRow(idealRow, takenRows);
      rows.set(match.id, row);
      takenRows.push(row);
    }
  }

  return rows;
};
