import type { BracketSlot, TournamentDetailMatch } from "@sarpbc/types";
import { getMatchWinnerParticipantId } from "./graph";
import { placeRows } from "./even-rows";
import type { BracketConnector, BracketFeeder, BracketLayoutMatch, BracketZone } from "./types";

export const buildConnectors = (matches: TournamentDetailMatch[], matchIds: Set<string>) =>
  matches.flatMap((match) =>
    (match.previousMatches ?? [])
      .filter((link) => matchIds.has(link.previousMatch))
      .map(
        (link) =>
          ({
            fromMatchId: link.previousMatch,
            linkType: link.type,
            targetSlot: link.slot === 0 ? "a" : "b",
            toMatchId: match.id,
          }) satisfies BracketConnector,
      ),
  );

const sideParticipant = (match: TournamentDetailMatch, slot: BracketSlot) =>
  match.participants?.find((participant) => participant.id === match.sides[slot]);

const sideFeeder = (
  match: TournamentDetailMatch,
  slot: BracketSlot,
  names: ReadonlyMap<string, string>,
) => {
  const link = match.previousMatches?.find((candidate) => candidate.slot === slot);
  const matchName = link === undefined ? undefined : names.get(link.previousMatch);
  const candidates = match.pendingSides?.find((side) => side.slot === slot)?.candidates;

  return link === undefined || matchName === undefined
    ? undefined
    : ({ candidates, matchName, type: link.type } satisfies BracketFeeder);
};

export const matchNames = (matches: readonly TournamentDetailMatch[]) =>
  new Map(matches.map((match) => [match.id, match.name]));

export const toLayoutMatch = (
  match: TournamentDetailMatch,
  column: number,
  row: number,
  names: ReadonlyMap<string, string>,
  zone?: BracketZone,
) => ({
  beginAt: match.beginAt,
  column,
  endAt: match.endAt,
  feederA: sideFeeder(match, 0, names),
  feederB: sideFeeder(match, 1, names),
  forfeitedBy: match.forfeitedBy,
  matchId: match.id,
  name: match.name,
  participantA: sideParticipant(match, 0),
  participantAId: match.sides[0] ?? undefined,
  participantB: sideParticipant(match, 1),
  participantBId: match.sides[1] ?? undefined,
  publicId: match.publicId,
  results: match.results,
  row,
  slug: match.slug,
  status: match.status,
  winnerParticipantId: getMatchWinnerParticipantId(match),
  zone,
});

export const finalizeSectionLayout = (
  matches: TournamentDetailMatch[],
  layoutMatches: BracketLayoutMatch[],
  maxColumn: number,
) => {
  const connectors = buildConnectors(matches, new Set(matches.map((match) => match.id)));
  const spread = placeRows(layoutMatches, connectors);

  return {
    columnCount: maxColumn + 1,
    connectors,
    height: spread.height,
    matches: spread.matches,
  };
};
