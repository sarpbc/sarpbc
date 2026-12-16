import { describe, expect, it } from "vitest";
import { ageShare, creditedTeam, knownRoster, placements } from "./ranking";

const at = (hour: number) => new Date(Date.UTC(2026, 11, 13, hour));

const series = (hour: number, winnerTeamId: string, loserTeamId: string) => ({
  at: at(hour),
  teamIds: [winnerTeamId, loserTeamId],
  winnerTeamId,
});

describe("ranking rules", () => {
  it("places teams by their last series, the winner of the final first", () => {
    expect(
      placements([
        series(18, "a", "b"),
        series(10, "b", "c"),
        series(12, "a", "d"),
        series(9, "c", "e"),
      ]),
    ).toStrictEqual([
      { place: 1, teamId: "a" },
      { place: 2, teamId: "b" },
      { place: 4, teamId: "d" },
      { place: 4, teamId: "c" },
      { place: 8, teamId: "e" },
    ]);
  });

  it("gives no place below the top sixteen", () => {
    const opening = Array.from({ length: 17 }, (_, index) =>
      series(index, "champion", `loser-${index}`),
    );

    const placed = placements(opening);
    expect(placed).toHaveLength(16);
    expect(placed.at(-1)).toStrictEqual({ place: 16, teamId: "loser-2" });
  });

  it("keeps a result whole, then fades it to nothing", () => {
    const now = new Date("2026-12-15T00:00:00Z");
    const ages = { expiryMonths: 12, fullMonths: 3 };
    expect(ageShare(new Date("2026-10-01T00:00:00Z"), now, ages)).toBe(1);
    expect(ageShare(new Date("2026-05-01T00:00:00Z"), now, ages)).toBeCloseTo(0.5, 1);
    expect(ageShare(new Date("2025-11-01T00:00:00Z"), now, ages)).toBe(0);
  });

  it("prefers the first whole trio over a partial roster", () => {
    expect(
      knownRoster([
        ["a", "b"],
        ["a", "b", "c"],
        ["d", "e", "f"],
      ]),
    ).toStrictEqual(["a", "b", "c"]);
    expect(knownRoster([[], ["a", "b"], ["c"]])).toStrictEqual(["a", "b"]);
    expect(knownRoster([["a"], []])).toBeNull();
  });

  it("credits the team that fields the core of the roster", () => {
    const settings = { partialRosterShare: 67 };
    const roster = ["a", "b", "c"];

    const fielded = (...teams: [string, string][]) =>
      creditedTeam(roster, new Map(teams), settings);

    expect(fielded(["a", "new"], ["b", "new"], ["c", "new"])).toStrictEqual({
      share: 1,
      teamId: "new",
    });
    expect(fielded(["a", "old"], ["b", "old"], ["c", "new"])).toStrictEqual({
      share: 0.67,
      teamId: "old",
    });
    expect(fielded(["a", "x"], ["b", "y"], ["c", "z"])).toBeNull();
  });
});
