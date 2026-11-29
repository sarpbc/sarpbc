import { BRACKET_SLOTS } from "@sarpbc/types";
import type {
  BracketLinkInput,
  BracketLinkType,
  BracketSlot,
  DataSource,
  EmptyBracketSize,
  MatchSides,
} from "@sarpbc/types";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

export interface BracketMatch {
  id: string;
  previousMatches: BracketLinkInput[];
}

export interface StageBracket {
  hasBracket: boolean;
  matches: BracketMatch[];
}

export const MAX_INCOMING_BRACKET_LINKS = 2;

export interface BracketLinkSpec {
  previousMatchId: string;
  type: BracketLinkType;
  slot: BracketSlot;
}

/** Reads the sides of a match written in side order, null standing for an empty side. */
export const toMatchSides = (participantIds: readonly (string | null)[]) => {
  if (participantIds.length > BRACKET_SLOTS.length) {
    throw new InvalidInputError(`A match has at most ${BRACKET_SLOTS.length} sides.`);
  }

  const ids = participantIds.filter((id) => id !== null);

  if (new Set(ids).size !== ids.length) {
    throw new InvalidInputError("Each participant can only play a match once.");
  }

  return [participantIds[0] ?? null, participantIds[1] ?? null] satisfies MatchSides;
};

/** Gives each link its side: its own slot, else the first side with neither a participant nor another link. */
export const assignBracketSlots = (sides: MatchSides, links: readonly BracketLinkInput[]) => {
  const taken = new Set(links.flatMap((link) => (link.slot === undefined ? [] : [link.slot])));

  return links.map(({ previousMatchId, type, slot }) => {
    if (slot !== undefined) {
      return { previousMatchId, slot, type } satisfies BracketLinkSpec;
    }

    const free = BRACKET_SLOTS.filter((candidate) => !taken.has(candidate));
    const chosen = free.find((candidate) => sides[candidate] === null) ?? free[0];

    if (chosen === undefined) {
      throw new InvalidInputError(
        "A match has two sides: link at most one previous match per side.",
      );
    }

    taken.add(chosen);

    return { previousMatchId, slot: chosen, type } satisfies BracketLinkSpec;
  });
};

/** Places the participants, stored in side order, on the two sides of a match: with the first side empty, a lone participant holds the second. */
export const placeSides = <P>(participants: readonly P[], firstSideEmpty: boolean) => {
  const [first = null, second = null] = participants;

  return (firstSideEmpty ? [null, first] : [first, second]) satisfies [P | null, P | null];
};

export const assertManualBracketMatch = (match: {
  source: DataSource;
  pandascoreId: number | null;
  tournament: { source: DataSource };
}) => {
  if (
    match.source === "pandascore" ||
    match.pandascoreId !== null ||
    match.tournament.source === "pandascore"
  ) {
    throw new InvalidInputError("PandaScore manages the bracket of this stage.");
  }
};

const feeds = (ancestorId: string, id: string, byId: ReadonlyMap<string, BracketMatch>) => {
  const seen = new Set<string>();
  const pending = [id];

  for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
    if (current === ancestorId) {
      return true;
    }

    if (seen.has(current)) {
      continue;
    }

    seen.add(current);

    for (const link of byId.get(current)?.previousMatches ?? []) {
      pending.push(link.previousMatchId);
    }
  }

  return false;
};

export const assertBracketLinks = (
  matchId: string,
  links: readonly BracketLinkSpec[],
  stage: StageBracket,
) => {
  if (links.length === 0) {
    return;
  }

  if (!stage.hasBracket) {
    throw new InvalidInputError(
      "Enable the bracket on this stage before linking its matches (hasBracket).",
    );
  }

  if (links.length > MAX_INCOMING_BRACKET_LINKS) {
    throw new InvalidInputError(
      `A match can be fed by at most ${MAX_INCOMING_BRACKET_LINKS} previous matches.`,
    );
  }

  const slots = links.map((link) => link.slot);

  if (new Set(slots).size !== slots.length) {
    throw new InvalidInputError("Two bracket links cannot feed the same side of a match.");
  }

  const previousIds = links.map((link) => link.previousMatchId);

  if (new Set(previousIds).size !== previousIds.length) {
    throw new InvalidInputError("Each previous match can only be linked once.");
  }

  if (previousIds.includes(matchId)) {
    throw new InvalidInputError("A match cannot feed itself.");
  }

  const byId = new Map(stage.matches.map((match) => [match.id, match]));
  const outsider = previousIds.find((id) => !byId.has(id));

  if (outsider !== undefined && outsider !== "") {
    throw new InvalidInputError(
      `Previous match "${outsider}" is not a match of this stage. Link matches of the same stage only.`,
    );
  }

  for (const link of links) {
    const taken = stage.matches.find(
      (match) =>
        match.id !== matchId &&
        match.previousMatches.some(
          (other) => other.previousMatchId === link.previousMatchId && other.type === link.type,
        ),
    );

    if (taken) {
      throw new InvalidInputError(
        `The ${link.type} of match "${link.previousMatchId}" already goes to match "${taken.id}".`,
      );
    }
  }

  if (previousIds.some((id) => feeds(matchId, id, byId))) {
    throw new InvalidInputError("These links would create a cycle in the bracket.");
  }
};

export interface EmptyBracketMatch {
  name: string;
  previousMatches: { index: number; type: BracketLinkType; slot: BracketSlot }[];
}

const roundName = (size: number) => {
  switch (size) {
    case 4: {
      return "Semifinal";
    }

    case 8: {
      return "Quarterfinal";
    }

    default: {
      return `Round of ${size}`;
    }
  }
};

export const emptySingleEliminationBracket = (teams: EmptyBracketSize) => {
  const matches: EmptyBracketMatch[] = [];
  let previousRound: number[] = [];

  for (let size: number = teams; size >= 2; size /= 2) {
    const round: number[] = [];

    for (let slot = 0; slot < size / 2; slot += 1) {
      round.push(matches.length);
      const feeders = previousRound.slice(slot * 2, slot * 2 + 2);
      matches.push({
        name: size === 2 ? "Grand Final" : `${roundName(size)} ${slot + 1}`,
        previousMatches: feeders.flatMap((index, side) => {
          const target = BRACKET_SLOTS[side];

          return target === undefined ? [] : [{ index, slot: target, type: "winner" as const }];
        }),
      });
    }

    previousRound = round;
  }

  return matches;
};
