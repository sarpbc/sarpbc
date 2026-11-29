import type { TournamentDetailMatch } from "@sarpbc/types";
import { computeGraphColumns } from "./columns";
import { finalizeSectionLayout, matchNames, toLayoutMatch } from "./connectors";
import { getWinnerParentIds, getWinnerParentIdsFromLinks } from "./graph";
import { getBracketSectionFromName } from "./round-names";
import { MIN_ROW_GAP, assignMatchRows, sortMatchesByBeginAt } from "./rows";

export interface DoubleEliminationSplit {
  upper: TournamentDetailMatch[];
  lower: TournamentDetailMatch[];
}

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

export const buildUnifiedDoubleEliminationLayout = (
  upperMatches: TournamentDetailMatch[],
  lowerMatches: TournamentDetailMatch[],
  allMatches: TournamentDetailMatch[],
) => {
  if (upperMatches.length === 0 && lowerMatches.length === 0) {
    return null;
  }

  const gridMatches = [...upperMatches, ...lowerMatches];
  const columns = computeGraphColumns(gridMatches);
  const names = matchNames(allMatches);
  const upperRows = assignMatchRows(upperMatches, columns);
  const lowerRows = assignMatchRows(lowerMatches, columns);

  const upperLayoutMatches = upperMatches.map((match) =>
    toLayoutMatch(match, columns.get(match.id) ?? 0, upperRows.get(match.id) ?? 0, names, "upper"),
  );

  const upperBand =
    upperLayoutMatches.length > 0
      ? Math.max(...upperLayoutMatches.map((match) => match.row)) + MIN_ROW_GAP
      : 0;

  const lowerLayoutMatches = lowerMatches.map((match) =>
    toLayoutMatch(
      match,
      columns.get(match.id) ?? 0,
      (lowerRows.get(match.id) ?? 0) + upperBand,
      names,
      "lower",
    ),
  );

  return finalizeSectionLayout(
    gridMatches,
    [...upperLayoutMatches, ...lowerLayoutMatches],
    Math.max(...columns.values(), 0),
  );
};
