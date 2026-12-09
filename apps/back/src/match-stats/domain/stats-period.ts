import type { RecordVenue, StatsFilter, StatsPeriod, TournamentFormat } from "@sarpbc/types";

export interface StatsRange {
  from: Date | null;
  to: Date | null;
}

/** The games a stats query counts; a null format or venue counts every one. */
export interface StatsSelection {
  range: StatsRange;
  format: TournamentFormat | null;
  venue: RecordVenue | null;
}

export const statsRange = (period: StatsPeriod, now: Date) => {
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

export const statsSelection = ({ period, format, venue }: StatsFilter, now: Date) =>
  ({ format, range: statsRange(period, now), venue }) satisfies StatsSelection;
