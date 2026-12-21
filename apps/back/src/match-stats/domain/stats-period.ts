import type { RecordVenue, StatsFilter, StatsPeriod, TournamentFormat } from "@sarpbc/types";

export interface StatsRange {
  from: Date | null;
  to: Date | null;
}

/** The games a stats query counts; a null field counts every one. */
export interface StatsSelection {
  range: StatsRange;
  format: TournamentFormat | null;
  venue: RecordVenue | null;
  teamSlug: string | null;
  opponentSlug: string | null;
}

const periodRange = (period: StatsPeriod, now: Date) => {
  if (period === "all") {
    return { from: null, to: null } satisfies StatsRange;
  }

  if (period === "last-3-months") {
    const from = new Date(now);
    from.setUTCMonth(from.getUTCMonth() - 3);

    return { from, to: null } satisfies StatsRange;
  }

  return {
    from: new Date(Date.UTC(period, 0, 1)),
    to: new Date(Date.UTC(period + 1, 0, 1)),
  } satisfies StatsRange;
};

const dayAfter = (day: string) => {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + 1);

  return date;
};

export const statsRange = (
  { period, since, until }: Pick<StatsFilter, "period" | "since" | "until">,
  now: Date,
) =>
  since === null && until === null
    ? periodRange(period, now)
    : ({
        from: since === null ? null : new Date(since),
        to: until === null ? null : dayAfter(until),
      } satisfies StatsRange);

export const statsSelection = (filter: StatsFilter, now: Date) =>
  ({
    format: filter.format,
    opponentSlug: filter.opponent,
    range: statsRange(filter, now),
    teamSlug: filter.team,
    venue: filter.venue,
  }) satisfies StatsSelection;
