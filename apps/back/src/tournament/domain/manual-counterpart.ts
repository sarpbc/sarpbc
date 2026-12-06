const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_LOOKBACK_MS = 31 * DAY_MS;

/** A link needs at least this confidence. */
export const SAFE_CONFIDENCE = 0.85;

/** With rosters on both sides, a link also needs this share of common teams. */
export const SAFE_PARTICIPANT_SHARE = 0.75;

/** A link also needs the runner-up this far below. */
export const SAFE_MARGIN = 0.15;

/** Below this confidence, a candidate is not worth a staff review. */
export const PROPOSAL_CONFIDENCE = 0.6;

const NAME_WEIGHT_WITH_TEAMS = 0.4;
const TEAM_WEIGHT = 0.45;
const NAME_WEIGHT_WITHOUT_TEAMS = 0.85;
const LEAGUE_WEIGHT = 0.15;
const UNKNOWN_LEAGUE_SCORE = 0.5;
const MAX_PROPOSED_CANDIDATES = 5;

const REGIONS = new Set([
  "apac",
  "asia",
  "eu",
  "europe",
  "mena",
  "na",
  "oce",
  "oceania",
  "sam",
  "ssa",
]);

/** A manual stage that may be the PandaScore one; names include the event's. */
export interface ManualCandidate {
  id: string;
  eventName: string;
  stageName: string;
  leagueId: string | null;
  leagueName: string | null;
  beginAt: Date | null;
  endAt: Date | null;
  /** The local teams of its participants. */
  teamIds: readonly string[];
}

export interface ProviderStage {
  eventName: string;
  stageName: string;
  /** The local league following the PandaScore league, when it was imported. */
  leagueId: string | null;
  leagueName: string | null;
  beginAt: Date | null;
  endAt: Date | null;
  /** The local teams PandaScore lists, through their PandaScore ids and those of their aliases. */
  teamIds: readonly string[];
}

export interface ScoredCandidate {
  id: string;
  /** Between 0 and 1. */
  confidence: number;
  /** Common teams over the larger roster, or null when a side has no roster. */
  teamShare: number | null;
  sameName: boolean;
}

export type CounterpartMatch =
  | { kind: "none" }
  | { kind: "safe"; best: ScoredCandidate; candidates: ScoredCandidate[] }
  | { kind: "ambiguous"; best: ScoredCandidate; candidates: ScoredCandidate[] };

const tokensOf = (...names: readonly (string | null)[]) =>
  new Set(
    names
      .join(" ")
      .normalize("NFKD")
      .replaceAll(/[̀-ͯ]/gu, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .filter(Boolean),
  );

type Discriminator = "letter" | "number" | "region";

const discriminatorOf = (token: string): Discriminator | null => {
  if (REGIONS.has(token)) {
    return "region";
  }

  if (/^[a-z]$/u.test(token)) {
    return "letter";
  }

  return /^\d{1,2}$/u.test(token) ? "number" : null;
};

const discriminators = (tokens: ReadonlySet<string>, kind: Discriminator) =>
  [...tokens]
    .filter((token) => discriminatorOf(token) === kind)
    .toSorted()
    .join(" ");

const conflicting = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  (["letter", "number", "region"] as const).some((kind) => {
    const left = discriminators(a, kind);
    const right = discriminators(b, kind);

    return left !== "" && right !== "" && left !== right;
  });

const jaccard = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>) => {
  const common = [...a].filter((item) => b.has(item)).length;
  const union = a.size + b.size - common;

  return union === 0 ? 0 : common / union;
};

const normalizedName = (name: string | null) => [...tokensOf(name)].join(" ");

const leagueScore = (candidate: ManualCandidate, stage: ProviderStage) => {
  if (candidate.leagueId === null || (stage.leagueId === null && stage.leagueName === null)) {
    return UNKNOWN_LEAGUE_SCORE;
  }

  const equivalent =
    candidate.leagueId === stage.leagueId ||
    (normalizedName(candidate.leagueName) !== "" &&
      normalizedName(candidate.leagueName) === normalizedName(stage.leagueName));

  return equivalent ? 1 : null;
};

const overlaps = (candidate: ManualCandidate, stage: ProviderStage) => {
  if (!candidate.beginAt || !stage.beginAt) {
    return false;
  }

  const candidateEnd = candidate.endAt ?? candidate.beginAt;
  const stageEnd = stage.endAt ?? stage.beginAt;

  return (
    candidate.beginAt.getTime() <= stageEnd.getTime() + DAY_MS &&
    stage.beginAt.getTime() <= candidateEnd.getTime() + DAY_MS
  );
};

const teamShare = (candidate: ManualCandidate, stage: ProviderStage) => {
  const ours = new Set(candidate.teamIds);
  const theirs = new Set(stage.teamIds);

  if (ours.size === 0 || theirs.size === 0) {
    return null;
  }

  const common = [...theirs].filter((id) => ours.has(id)).length;

  return common / Math.max(ours.size, theirs.size);
};

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Null when the candidate cannot be this stage: another league, other dates or a conflicting name. */
export const scoreCandidate = (candidate: ManualCandidate, stage: ProviderStage) => {
  const league = leagueScore(candidate, stage);
  const ours = tokensOf(candidate.eventName, candidate.stageName);
  const theirs = tokensOf(stage.eventName, stage.stageName);

  if (
    league === null ||
    !overlaps(candidate, stage) ||
    theirs.size === 0 ||
    conflicting(ours, theirs)
  ) {
    return null;
  }

  const name = jaccard(ours, theirs);
  const share = teamShare(candidate, stage);

  const confidence =
    share === null
      ? NAME_WEIGHT_WITHOUT_TEAMS * name + LEAGUE_WEIGHT * league
      : NAME_WEIGHT_WITH_TEAMS * name + TEAM_WEIGHT * share + LEAGUE_WEIGHT * league;

  return {
    confidence: round(confidence),
    id: candidate.id,
    sameName: name === 1,
    teamShare: share === null ? null : round(share),
  } satisfies ScoredCandidate;
};

const isSafe = (best: ScoredCandidate, runnerUp: ScoredCandidate | undefined) =>
  best.confidence >= SAFE_CONFIDENCE &&
  best.confidence - (runnerUp?.confidence ?? 0) >= SAFE_MARGIN &&
  (best.teamShare === null ? best.sameName : best.teamShare >= SAFE_PARTICIPANT_SHARE);

/**
 * Links a PandaScore stage to one manual stage only when it is clearly the one: confident, ahead
 * of every other candidate, and backed by the rosters or, without rosters, by the same name.
 */
export const findManualCounterpart = ((stage, candidates) => {
  const scored = candidates
    .flatMap((candidate) => scoreCandidate(candidate, stage) ?? [])
    .toSorted((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));

  const [best, runnerUp] = scored;

  if (best === undefined || best.confidence < PROPOSAL_CONFIDENCE) {
    return { kind: "none" };
  }

  const proposed = scored
    .filter(({ confidence }) => confidence >= PROPOSAL_CONFIDENCE)
    .slice(0, MAX_PROPOSED_CANDIDATES);

  return isSafe(best, runnerUp)
    ? { best, candidates: proposed, kind: "safe" }
    : { best, candidates: proposed, kind: "ambiguous" };
}) satisfies (stage: ProviderStage, candidates: readonly ManualCandidate[]) => CounterpartMatch;

export const counterpartSearchWindow = (stage: Pick<ProviderStage, "beginAt" | "endAt">) => {
  if (!stage.beginAt) {
    return null;
  }

  const end = stage.endAt ?? stage.beginAt;

  return {
    from: new Date(stage.beginAt.getTime() - SEARCH_LOOKBACK_MS),
    to: new Date(end.getTime() + DAY_MS),
  };
};
