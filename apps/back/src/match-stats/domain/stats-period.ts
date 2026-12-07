import type { StatsPeriod } from "@sarpbc/types";

export interface StatsRange {
  from: Date | null;
  to: Date | null;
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
