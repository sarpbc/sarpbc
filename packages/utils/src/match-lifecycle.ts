type Instant = Date | string | number;

export interface MatchLifecycle {
  status?: string | null;
  beginAt?: Instant | null;
  endAt?: Instant | null;
}

interface MatchResultScore {
  participantId: string;
  score: number;
}

const toMillis = (value: Instant) => new Date(value).getTime();

export const isMatchFinished = (match: MatchLifecycle) =>
  Boolean(match.endAt) || match.status === "finished";

export const MATCH_LIVE_WINDOW_MS = 6 * 60 * 60 * 1000;

const beginMillis = ({ beginAt }: MatchLifecycle) =>
  beginAt === null || beginAt === undefined || beginAt === "" || beginAt === 0
    ? null
    : toMillis(beginAt);

export const isMatchStarted = (match: MatchLifecycle, now: Instant) => {
  const begin = beginMillis(match);

  return !isMatchFinished(match) && begin !== null && begin <= toMillis(now);
};

export const isMatchLive = (match: MatchLifecycle, now: Instant) => {
  const begin = beginMillis(match);

  return (
    isMatchStarted(match, now) && begin !== null && toMillis(now) - begin <= MATCH_LIVE_WINDOW_MS
  );
};

export const winnerFromResults = (results: readonly MatchResultScore[]) => {
  const scored = results.filter((result) => result.participantId);

  if (scored.length < 2) {
    return null;
  }

  const top = Math.max(...scored.map((result) => result.score));
  const leaders = scored.filter((result) => result.score === top);

  const leader: (typeof leaders)[number] | undefined = leaders[0];

  return leaders.length === 1 && leader !== undefined ? leader.participantId : null;
};
