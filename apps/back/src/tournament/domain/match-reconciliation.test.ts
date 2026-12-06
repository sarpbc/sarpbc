import { describe, expect, it } from "vitest";
import { pairMatches, roundKey, sameRound } from "./match-reconciliation";

const at = (day: number, hour = 12) => new Date(Date.UTC(2027, 0, day, hour));

const match = (id: string, name: string, sides: string[], beginAt: Date | null) => ({
  beginAt,
  id,
  name,
  sides,
});

describe(roundKey, () => {
  it("reads the bracket and round of site and PandaScore names", () => {
    expect(roundKey("Upper Bracket Quarterfinal 2")).toStrictEqual({
      bracket: "upper",
      round: "quarterfinal",
    });
    expect(roundKey("Upper bracket quarter-final 2: KC vs G2")).toStrictEqual({
      bracket: "upper",
      round: "quarterfinal",
    });
  });

  it("reads numbered rounds, grand finals and names without a round", () => {
    expect(roundKey("Lower Bracket Round 2")).toStrictEqual({ bracket: "lower", round: "round-2" });
    expect(roundKey("Grand Final")).toStrictEqual({ bracket: "grand", round: "final" });
    expect(roundKey("Semi-final 1")).toStrictEqual({ bracket: null, round: "semifinal" });
    expect(roundKey("Match 12")).toStrictEqual({ bracket: null, round: null });
  });

  it("treats a part a name leaves out as fitting any round", () => {
    expect(sameRound(roundKey("Final"), roundKey("Grand Final"))).toBe(true);
    expect(sameRound(roundKey("Match 3"), roundKey("Lower bracket final"))).toBe(true);
    expect(sameRound(roundKey("Upper Bracket Final"), roundKey("Grand Final"))).toBe(false);
    expect(sameRound(roundKey("Lower Bracket Final"), roundKey("Upper Bracket Final"))).toBe(false);
  });
});

describe(pairMatches, () => {
  it("pairs the same two teams in the same round whatever their side order", () => {
    const pairs = pairMatches(
      [match("ps-1", "Upper bracket quarterfinal 1: G2 vs KC", ["g2", "kc"], at(15))],
      [
        match("site-qf1", "Upper Bracket Quarterfinal 1", ["kc", "g2"], at(15, 10)),
        match("site-qf2", "Upper Bracket Quarterfinal 2", ["bds", "furia"], at(15, 14)),
      ],
    );

    expect(pairs).toStrictEqual(new Map([["ps-1", "site-qf1"]]));
  });

  it("keeps an upper bracket meeting, its lower bracket rematch and the grand final apart", () => {
    const pairs = pairMatches(
      [
        match("ps-gf", "Grand final: KC vs G2", ["kc", "g2"], at(18)),
        match("ps-ub", "Upper bracket semifinal 1", ["kc", "g2"], at(16)),
        match("ps-lb", "Lower bracket final", ["g2", "kc"], at(17)),
      ],
      [
        match("site-gf", "Grand Final", ["g2", "kc"], at(18)),
        match("site-lb", "Lower Bracket Final", ["kc", "g2"], at(17)),
        match("site-ub", "Upper Bracket Semifinal 1", ["kc", "g2"], at(16)),
      ],
    );

    expect(pairs).toStrictEqual(
      new Map([
        ["ps-ub", "site-ub"],
        ["ps-lb", "site-lb"],
        ["ps-gf", "site-gf"],
      ]),
    );
  });

  it("chooses the closest meeting in time when names do not tell rounds apart", () => {
    const pairs = pairMatches(
      [
        match("ps-a", "Match 1", ["kc", "g2"], at(15)),
        match("ps-b", "Match 9", ["kc", "g2"], at(17)),
      ],
      [
        match("site-late", "Series", ["kc", "g2"], at(17, 13)),
        match("site-early", "Series", ["kc", "g2"], at(15, 11)),
      ],
    );

    expect(pairs).toStrictEqual(
      new Map([
        ["ps-a", "site-early"],
        ["ps-b", "site-late"],
      ]),
    );
  });

  it("uses a local match once and leaves unmatched or one-sided matches unpaired", () => {
    const pairs = pairMatches(
      [
        match("ps-1", "Round 1", ["kc", "g2"], at(15)),
        match("ps-2", "Round 1", ["kc", "g2"], at(15)),
        match("ps-3", "Round 2", ["bds", "ssg"], at(16)),
        match("ps-4", "Round 3", ["kc"], at(17)),
      ],
      [
        match("site-1", "Round 1", ["kc", "g2"], at(15)),
        match("site-4", "Round 3", ["kc"], at(17)),
      ],
    );

    expect(pairs).toStrictEqual(new Map([["ps-1", "site-1"]]));
  });
});
