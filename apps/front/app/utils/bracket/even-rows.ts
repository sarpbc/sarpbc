import { BRACKET_MATCH_HEIGHT, BRACKET_ROW_STEP, BRACKET_VERTICAL_GAP } from "./geometry";
import type { BracketConnector, BracketLayoutMatch } from "./types";

const ZONE_GAP = BRACKET_ROW_STEP * 2;

const treeOrder = (matches: BracketLayoutMatch[], connectors: BracketConnector[]) => {
  const zones = new Map(matches.map((match) => [match.matchId, match.zone]));
  const feeders = new Map<string, BracketConnector[]>();
  const fed = new Set<string>();

  for (const connector of connectors) {
    const sameZone =
      zones.has(connector.fromMatchId) &&
      zones.get(connector.fromMatchId) === zones.get(connector.toMatchId);

    if (connector.linkType === "winner" && sameZone) {
      feeders.set(connector.toMatchId, [...(feeders.get(connector.toMatchId) ?? []), connector]);
      fed.add(connector.fromMatchId);
    }
  }

  const order = new Map<string, number>();
  let nextLeaf = 0;

  const visit = (matchId: string): number => {
    const known = order.get(matchId);

    if (known !== undefined) {
      return known;
    }

    const keys = (feeders.get(matchId) ?? [])
      .toSorted((a, b) => a.targetSlot.localeCompare(b.targetSlot))
      .map((feeder) => visit(feeder.fromMatchId));

    if (keys.length === 0) {
      nextLeaf += 1;
    }

    const key =
      keys.length > 0 ? keys.reduce((sum, value) => sum + value, 0) / keys.length : nextLeaf;

    order.set(matchId, key);

    return key;
  };

  for (const root of matches
    .filter((match) => !fed.has(match.matchId))
    .toSorted((a, b) => a.row - b.row)) {
    visit(root.matchId);
  }

  return order;
};

const byColumn = (matches: BracketLayoutMatch[], order?: ReadonlyMap<string, number>) => {
  const columns = new Map<number, BracketLayoutMatch[]>();

  for (const match of matches) {
    columns.set(match.column, [...(columns.get(match.column) ?? []), match]);
  }

  const key = (match: BracketLayoutMatch) => order?.get(match.matchId) ?? match.row;

  return [...columns.values()].map((column) =>
    column.toSorted((a, b) => key(a) - key(b) || a.row - b.row),
  );
};

const bandHeight = (matches: BracketLayoutMatch[]) => {
  const densest = Math.max(0, ...byColumn(matches).map((column) => column.length));

  return densest === 0 ? 0 : densest * BRACKET_MATCH_HEIGHT + (densest + 1) * BRACKET_VERTICAL_GAP;
};

const MIN_STEP = BRACKET_MATCH_HEIGHT + BRACKET_VERTICAL_GAP;

const evenTops = (column: BracketLayoutMatch[], top: number, height: number) => {
  const gap = (height - column.length * BRACKET_MATCH_HEIGHT) / (column.length + 1);

  return column.map((_, index) => top + gap * (index + 1) + index * BRACKET_MATCH_HEIGHT);
};

const separate = (wanted: number[], top: number, height: number) => {
  const tops = [...wanted];

  for (let index = 1; index < tops.length; index += 1) {
    tops[index] = Math.max(tops[index] ?? 0, (tops[index - 1] ?? 0) + MIN_STEP);
  }

  let floor = top + height - BRACKET_VERTICAL_GAP - BRACKET_MATCH_HEIGHT;

  for (let index = tops.length - 1; index >= 0; index -= 1) {
    tops[index] = Math.max(top + BRACKET_VERTICAL_GAP, Math.min(tops[index] ?? 0, floor));
    floor = (tops[index] ?? 0) - MIN_STEP;
  }

  return tops;
};

const winnerFeeders = (connectors: BracketConnector[]) => {
  const feeders = new Map<string, string[]>();

  for (const connector of connectors) {
    if (connector.linkType === "winner") {
      feeders.set(connector.toMatchId, [
        ...(feeders.get(connector.toMatchId) ?? []),
        connector.fromMatchId,
      ]);
    }
  }

  return feeders;
};

interface Band {
  matches: BracketLayoutMatch[];
  top: number;
  height: number;
}

/**
 * Places every match at the middle of the matches whose winners it receives, and spaces the other
 * matches of a column evenly within their zone: the upper band on top, the lower band under it,
 * and the matches both feed across the whole height.
 */
export const placeRows = (matches: BracketLayoutMatch[], connectors: BracketConnector[]) => {
  const order = treeOrder(matches, connectors);
  const feeders = winnerFeeders(connectors);
  const upper = matches.filter((match) => match.zone === undefined || match.zone === "upper");
  const lower = matches.filter((match) => match.zone === "lower");
  const finals = matches.filter((match) => match.zone === "final");

  const upperHeight = bandHeight(upper);
  const lowerHeight = bandHeight(lower);
  const lowerTop = upperHeight > 0 && lowerHeight > 0 ? upperHeight + ZONE_GAP : 0;
  const height = Math.max(upperHeight, lowerTop + lowerHeight, bandHeight(finals));

  const bands: Band[] = [
    { height: upperHeight, matches: upper, top: 0 },
    { height: lowerHeight, matches: lower, top: lowerTop },
    { height, matches: finals, top: 0 },
  ];

  const groups = bands
    .flatMap((band) => byColumn(band.matches, order).map((column) => ({ ...band, column })))
    .toSorted((a, b) => (a.column[0]?.column ?? 0) - (b.column[0]?.column ?? 0));

  const tops = new Map<string, number>();

  for (const group of groups) {
    const even = evenTops(group.column, group.top, group.height);

    const wanted = group.column.map((match, index) => {
      const placed = (feeders.get(match.matchId) ?? []).flatMap((id) => tops.get(id) ?? []);

      return placed.length > 0
        ? placed.reduce((sum, value) => sum + value, 0) / placed.length
        : (even[index] ?? 0);
    });

    const separated = separate(wanted, group.top, group.height);

    for (const [index, match] of group.column.entries()) {
      tops.set(match.matchId, separated[index] ?? 0);
    }
  }

  return {
    height,
    matches: matches.map((match) => ({
      ...match,
      row: (tops.get(match.matchId) ?? 0) / BRACKET_ROW_STEP,
    })),
  };
};
