import type { StatsPeriod } from "@sarpbc/types";
import { describe, expect, it } from "vitest";
import { statsRange, statsSelection } from "./stats-period";

const inPeriod = (period: StatsPeriod) => ({ period, since: null, until: null });

const now = new Date("2026-05-31T12:00:00.000Z");

describe(statsRange, () => {
  it("leaves every game in for all time", () => {
    expect(statsRange(inPeriod("all"), now)).toStrictEqual({ from: null, to: null });
  });

  it("starts three months back for the recent period", () => {
    expect(statsRange(inPeriod("last-3-months"), now)).toStrictEqual({
      from: new Date("2026-03-03T12:00:00.000Z"),
      to: null,
    });
  });

  it("covers one calendar year", () => {
    expect(statsRange(inPeriod(2024), now)).toStrictEqual({
      from: new Date("2024-01-01T00:00:00.000Z"),
      to: new Date("2025-01-01T00:00:00.000Z"),
    });
  });

  it("covers both days of custom dates and ignores the period", () => {
    expect(
      statsRange({ period: 2024, since: "2025-12-30", until: "2025-12-31" }, now),
    ).toStrictEqual({
      from: new Date("2025-12-30T00:00:00.000Z"),
      to: new Date("2026-01-01T00:00:00.000Z"),
    });
  });

  it("leaves the missing side of custom dates open", () => {
    expect(statsRange({ period: 2024, since: "2025-12-30", until: null }, now)).toStrictEqual({
      from: new Date("2025-12-30T00:00:00.000Z"),
      to: null,
    });
    expect(statsRange({ period: 2024, since: null, until: "2025-12-31" }, now)).toStrictEqual({
      from: null,
      to: new Date("2026-01-01T00:00:00.000Z"),
    });
  });
});

describe(statsSelection, () => {
  it("keeps the format, venue and teams next to the period range", () => {
    expect(
      statsSelection(
        {
          format: "1v1",
          opponent: "vitality",
          period: 2024,
          since: null,
          team: "karmine-corp",
          until: null,
          venue: "lan",
        },
        now,
      ),
    ).toStrictEqual({
      format: "1v1",
      opponentSlug: "vitality",
      range: {
        from: new Date("2024-01-01T00:00:00.000Z"),
        to: new Date("2025-01-01T00:00:00.000Z"),
      },
      teamSlug: "karmine-corp",
      venue: "lan",
    });
  });
});
