/** A match as reconciliation sees it: its sides are participant or team ids, in any order. */
export interface ReconcilableMatch {
  id: string;
  name: string;
  beginAt: Date | null;
  sides: readonly string[];
}

type BracketSide = "upper" | "lower" | "grand";

/** The round a match name states; a part the name leaves out is null and fits any round. */
export interface RoundKey {
  bracket: BracketSide | null;
  round: string | null;
}

const BRACKET_WORDS = new Map(
  Object.entries({
    gf: "grand",
    grand: "grand",
    lb: "lower",
    loser: "lower",
    losers: "lower",
    lower: "lower",
    ub: "upper",
    upper: "upper",
    winner: "upper",
    winners: "upper",
  } satisfies Record<string, BracketSide>),
);

const ROUND_WORDS = new Map(
  Object.entries({
    f: "final",
    final: "final",
    finals: "final",
    qf: "quarterfinal",
    quarter: "quarterfinal",
    quarterfinal: "quarterfinal",
    quarterfinals: "quarterfinal",
    semi: "semifinal",
    semifinal: "semifinal",
    semifinals: "semifinal",
    sf: "semifinal",
  }),
);

const roundPart = (name: string) =>
  name
    .toLowerCase()
    .split(":")[0]
    .split(/\bvs\.?\b/u)[0]
    .split(/[^a-z0-9]+/u)
    .filter(Boolean);

const numberedRound = (tokens: readonly string[]) => {
  const index = tokens.findIndex((token) => token === "round" || /^r\d+$/u.test(token));

  if (index === -1) {
    return null;
  }

  const token = tokens[index];
  const number = token === "round" ? tokens[index + 1] : token.slice(1);

  return number !== undefined && /^\d+$/u.test(number) ? `round-${Number(number)}` : null;
};

export const roundKey = (name: string) => {
  const tokens = roundPart(name);
  const bracket = tokens.map((token) => BRACKET_WORDS.get(token)).find(Boolean) ?? null;

  const round =
    tokens.map((token) => ROUND_WORDS.get(token)).find(Boolean) ?? numberedRound(tokens);

  return { bracket, round } satisfies RoundKey;
};

const fits = <T>(a: T | null, b: T | null) => a === null || b === null || a === b;

export const sameRound = (a: RoundKey, b: RoundKey) =>
  fits(a.bracket, b.bracket) && fits(a.round, b.round);

const pairKey = (sides: readonly string[]) => {
  const distinct = [...new Set(sides)];

  return distinct.length === 2 ? distinct.toSorted().join("|") : null;
};

const distance = (a: Date | null, b: Date | null) =>
  a === null || b === null ? Number.POSITIVE_INFINITY : Math.abs(a.getTime() - b.getTime());

/**
 * Pairs each incoming match with the local match of the same two sides in the same round, the
 * closest in time when the teams met more than once. A local match is used at most once, and a
 * match without both sides is never paired.
 */
export const pairMatches = (
  incoming: readonly ReconcilableMatch[],
  local: readonly ReconcilableMatch[],
) => {
  const used = new Set<string>();
  const pairs = new Map<string, string>();

  const ordered = incoming.toSorted(
    (a, b) => (a.beginAt?.getTime() ?? 0) - (b.beginAt?.getTime() ?? 0),
  );

  for (const match of ordered) {
    const key = pairKey(match.sides);
    const round = roundKey(match.name);

    const closest =
      key === null
        ? undefined
        : local
            .filter(
              (candidate) =>
                !used.has(candidate.id) &&
                pairKey(candidate.sides) === key &&
                sameRound(round, roundKey(candidate.name)),
            )
            .toSorted(
              (a, b) => distance(a.beginAt, match.beginAt) - distance(b.beginAt, match.beginAt),
            )[0];

    if (closest) {
      used.add(closest.id);
      pairs.set(match.id, closest.id);
    }
  }

  return pairs;
};
