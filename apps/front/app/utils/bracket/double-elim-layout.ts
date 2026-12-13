import type { TournamentDetailMatch } from "@sarpbc/types";
import { computeGraphColumns } from "./columns";
import { finalizeSectionLayout, matchNames, toLayoutMatch } from "./connectors";
import { getParentIds, getWinnerParentIds, getWinnerParentIdsFromLinks } from "./graph";
import { getBracketSectionFromName } from "./round-names";
import { MIN_ROW_GAP, assignMatchRows, nextAvailableRow, sortMatchesByBeginAt } from "./rows";

const propagateLowerFromWinnerParents = (
  matches: TournamentDetailMatch[],
  matchIds: Set<string>,
  lowerIds: Set<string>,
  upperIds: Set<string>,
) => {
  let changed = false;

  for (const match of matches) {
    if (upperIds.has(match.id) || getBracketSectionFromName(match.name) === "upper") {
      continue;
    }

    const winnerParents = getWinnerParentIds(match, matchIds);

    if (winnerParents.some((parentId) => lowerIds.has(parentId)) && !lowerIds.has(match.id)) {
      lowerIds.add(match.id);
      upperIds.delete(match.id);
      changed = true;
    }
  }

  return changed;
};

const propagateLowerFromLinks = (
  matches: TournamentDetailMatch[],
  matchIds: Set<string>,
  matchById: Map<string, TournamentDetailMatch>,
  lowerIds: Set<string>,
  upperIds: Set<string>,
) => {
  let changed = false;

  for (const match of matches) {
    if (lowerIds.has(match.id) || upperIds.has(match.id)) {
      continue;
    }

    for (const parentId of getWinnerParentIdsFromLinks(match)) {
      if (!lowerIds.has(parentId) || !matchIds.has(parentId)) {
        continue;
      }

      const parent = matchById.get(parentId);

      if (getBracketSectionFromName(parent?.name) === "upper") {
        continue;
      }

      if (!lowerIds.has(match.id)) {
        lowerIds.add(match.id);
        changed = true;
      }
    }
  }

  return changed;
};

/**
 * Double-elimination split: matches fed by a loser, and everything their winners feed, form the
 * lower bracket with the cross-bracket finals. Round names place matches whose feeder links are
 * missing, as PandaScore often leaves lower round 1 unlinked.
 */
export const splitDoubleEliminationMatches = (matches: TournamentDetailMatch[]) => {
  const matchIds = new Set(matches.map((match) => match.id));
  const matchById = new Map(matches.map((match) => [match.id, match]));
  const lowerIds = new Set<string>();
  const upperIds = new Set<string>();

  for (const match of matches) {
    const section = getBracketSectionFromName(match.name);

    if (section === "upper") {
      upperIds.add(match.id);
    } else if (section === "lower" || section === "finals") {
      lowerIds.add(match.id);
    }
  }

  for (const match of matches) {
    const hasLoserFeed = match.previousMatches?.some((link) => link.type === "loser");

    if (hasLoserFeed) {
      lowerIds.add(match.id);
      upperIds.delete(match.id);
    }
  }

  let changed = true;

  while (changed) {
    const fedByWinners = propagateLowerFromWinnerParents(matches, matchIds, lowerIds, upperIds);
    const fedByLinks = propagateLowerFromLinks(matches, matchIds, matchById, lowerIds, upperIds);
    changed = fedByWinners || fedByLinks;
  }

  for (const match of matches) {
    if (getBracketSectionFromName(match.name) === "upper") {
      lowerIds.delete(match.id);
    }
  }

  const lower = sortMatchesByBeginAt(matches.filter((match) => lowerIds.has(match.id)));
  const upper = sortMatchesByBeginAt(matches.filter((match) => !lowerIds.has(match.id)));

  return { lower, upper };
};

const childIdsByParent = (matches: TournamentDetailMatch[], matchIds: Set<string>) => {
  const children = new Map<string, string[]>();

  for (const match of matches) {
    for (const parentId of getWinnerParentIds(match, matchIds)) {
      children.set(parentId, [...(children.get(parentId) ?? []), match.id]);
    }
  }

  return children;
};

const findFinalIds = (upperIds: Set<string>, lowerMatches: TournamentDetailMatch[]) => {
  const finalIds = new Set<string>();
  let changed = true;

  while (changed) {
    changed = false;

    for (const match of lowerMatches) {
      const fedByFinalist = (match.previousMatches ?? []).some(
        (link) =>
          link.type === "winner" &&
          (upperIds.has(link.previousMatch) || finalIds.has(link.previousMatch)),
      );

      if (fedByFinalist && !finalIds.has(match.id)) {
        finalIds.add(match.id);
        changed = true;
      }
    }
  }

  return finalIds;
};

const alignUpperColumns = (
  upperMatches: TournamentDetailMatch[],
  lowerMatches: TournamentDetailMatch[],
  lowerColumns: Map<string, number>,
) => {
  const forward = computeGraphColumns(upperMatches);
  const children = childIdsByParent(upperMatches, new Set(forward.keys()));
  const loserTargets = new Map<string, number>();

  for (const match of lowerMatches) {
    const column = lowerColumns.get(match.id) ?? 0;

    for (const link of match.previousMatches ?? []) {
      if (link.type === "loser" && forward.has(link.previousMatch)) {
        loserTargets.set(
          link.previousMatch,
          Math.min(column, loserTargets.get(link.previousMatch) ?? column),
        );
      }
    }
  }

  const columns = new Map<string, number>();

  const byForwardDesc = upperMatches.toSorted(
    (a, b) => (forward.get(b.id) ?? 0) - (forward.get(a.id) ?? 0),
  );

  for (const match of byForwardDesc) {
    const limits = (children.get(match.id) ?? []).map((id) => (columns.get(id) ?? 0) - 1);
    const loserTarget = loserTargets.get(match.id);

    if (loserTarget !== undefined) {
      limits.push(loserTarget);
    }

    columns.set(match.id, limits.length > 0 ? Math.min(...limits) : (forward.get(match.id) ?? 0));
  }

  return columns;
};

const placeFinalColumns = (finals: TournamentDetailMatch[], columns: Map<string, number>) => {
  let changed = true;

  while (changed) {
    changed = false;

    for (const match of finals) {
      const parentColumns = getParentIds(match, new Set(columns.keys())).map(
        (id) => columns.get(id) ?? 0,
      );

      const column = parentColumns.length > 0 ? Math.max(...parentColumns) + 1 : 0;

      if (columns.get(match.id) !== column) {
        columns.set(match.id, column);
        changed = true;
      }
    }
  }
};

const placeFinalRows = (
  finals: TournamentDetailMatch[],
  columns: Map<string, number>,
  rows: Map<string, number>,
) => {
  const takenByColumn = new Map<number, number[]>();
  const byColumn = finals.toSorted((a, b) => (columns.get(a.id) ?? 0) - (columns.get(b.id) ?? 0));

  for (const match of byColumn) {
    const parentRows = getParentIds(match, new Set(rows.keys())).map((id) => rows.get(id) ?? 0);

    const idealRow =
      parentRows.length > 0 ? parentRows.reduce((sum, row) => sum + row, 0) / parentRows.length : 0;

    const column = columns.get(match.id) ?? 0;
    const taken = takenByColumn.get(column) ?? [];
    const row = nextAvailableRow(Math.round(idealRow), taken);

    rows.set(match.id, row);
    takenByColumn.set(column, [...taken, row]);
  }
};

/**
 * Lays the lower bracket one column after the first upper round, moves each upper round to the
 * column its losers drop into, so both finals line up, and puts the matches both brackets feed
 * after them, between the two bands.
 */
export const buildUnifiedDoubleEliminationLayout = (
  upperMatches: TournamentDetailMatch[],
  lowerMatches: TournamentDetailMatch[],
  allMatches: TournamentDetailMatch[],
) => {
  if (upperMatches.length === 0 && lowerMatches.length === 0) {
    return null;
  }

  const finalIds = findFinalIds(new Set(upperMatches.map((match) => match.id)), lowerMatches);
  const lowerCore = lowerMatches.filter((match) => !finalIds.has(match.id));
  const finals = lowerMatches.filter((match) => finalIds.has(match.id));

  const lowerColumns = new Map(
    [...computeGraphColumns(lowerCore)].map(([id, column]) => [id, column + 1]),
  );

  const placed = new Map([
    ...alignUpperColumns(upperMatches, lowerCore, lowerColumns),
    ...lowerColumns,
  ]);

  placeFinalColumns(finals, placed);

  const firstColumn = Math.min(...placed.values());
  const columns = new Map([...placed].map(([id, column]) => [id, column - firstColumn]));

  const upperRows = assignMatchRows(upperMatches, columns);
  const upperBand = upperMatches.length > 0 ? Math.max(...upperRows.values()) + MIN_ROW_GAP * 2 : 0;
  const lowerRows = assignMatchRows(lowerCore, columns);

  const rows = new Map([
    ...upperRows,
    ...[...lowerRows].map(([id, row]) => [id, row + upperBand] as const),
  ]);

  placeFinalRows(finals, columns, rows);

  const zoneOf = (id: string) => {
    if (finalIds.has(id)) {
      return "final";
    }

    return lowerColumns.has(id) ? "lower" : "upper";
  };

  const names = matchNames(allMatches);
  const gridMatches = [...upperMatches, ...lowerMatches];

  return finalizeSectionLayout(
    gridMatches,
    gridMatches.map((match) =>
      toLayoutMatch(
        match,
        columns.get(match.id) ?? 0,
        rows.get(match.id) ?? 0,
        names,
        zoneOf(match.id),
      ),
    ),
    Math.max(...columns.values(), 0),
  );
};
