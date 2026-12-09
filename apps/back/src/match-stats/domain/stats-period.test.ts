import { describe, expect, it } from "vitest";
import { statsRange, statsSelection } from "./stats-period";

const now = new Date("2026-05-31T12:00:00.000Z");

describe(statsRange, () => {
  it("leaves every game in for all time", () => {
    expect(statsRange("all", now)).toStrictEqual({ from: null, to: null });
  });

  it("starts three months back for the recent period", () => {
    expect(statsRange("last-3-months", now)).toStrictEqual({
      from: new Date("2026-03-03T12:00:00.000Z"),
      to: null,
    });
  });

  it("covers one calendar year", () => {
    expect(statsRange(2024, now)).toStrictEqual({
      from: new Date("2024-01-01T00:00:00.000Z"),
      to: new Date("2025-01-01T00:00:00.000Z"),
    });
  });
});

describe(statsSelection, () => {
  it("keeps the format and venue next to the period range", () => {
    expect(statsSelection({ format: "1v1", period: 2024, venue: "lan" }, now)).toStrictEqual({
      format: "1v1",
      range: {
        from: new Date("2024-01-01T00:00:00.000Z"),
        to: new Date("2025-01-01T00:00:00.000Z"),
      },
      venue: "lan",
    });
  });
});
