import { describe, expect, it } from "vitest";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import {
  assertBracketLinks,
  assertManualBracketMatch,
  assignBracketSlots,
  emptySingleEliminationBracket,
  placeSides,
  toMatchSides,
} from "./bracket";
import type { BracketLinkInput } from "@sarpbc/types";

const unlinked = (id: string) => {
  const previousMatches: BracketLinkInput[] = [];

  return { id, previousMatches };
};

const stage = () => ({
  hasBracket: true,
  matches: ["semi-1", "semi-2", "final", "third"].map(unlinked),
});

describe("bracket links", () => {
  const semis = [
    { previousMatchId: "semi-1", slot: 0, type: "winner" },
    { previousMatchId: "semi-2", slot: 1, type: "winner" },
  ] as const;

  it("links two semifinals into a final", () => {
    expect(() => {
      assertBracketLinks("final", [...semis], stage());
    }).not.toThrow();
  });

  it("accepts clearing the links of a stage without a bracket", () => {
    expect(() => {
      assertBracketLinks("final", [], { ...stage(), hasBracket: false });
    }).not.toThrow();
  });

  it("refuses links on a stage without a bracket", () => {
    expect(() => {
      assertBracketLinks("final", [...semis], { ...stage(), hasBracket: false });
    }).toThrow(/hasBracket/u);
  });

  it("refuses a previous match from another stage", () => {
    expect(() => {
      assertBracketLinks(
        "final",
        [{ previousMatchId: "elsewhere", slot: 0, type: "winner" }],
        stage(),
      );
    }).toThrow(/same stage/u);
  });

  it("refuses more than two incoming links", () => {
    expect(() => {
      assertBracketLinks(
        "final",
        [...semis, { previousMatchId: "third", slot: 0, type: "winner" }],
        stage(),
      );
    }).toThrow(/at most 2/u);
  });

  it("refuses the same previous match twice and a match feeding itself", () => {
    expect(() => {
      assertBracketLinks(
        "final",
        [
          { previousMatchId: "semi-1", slot: 0, type: "winner" },
          { previousMatchId: "semi-1", slot: 1, type: "loser" },
        ],
        stage(),
      );
    }).toThrow(InvalidInputError);
    expect(() => {
      assertBracketLinks("final", [{ previousMatchId: "final", slot: 0, type: "winner" }], stage());
    }).toThrow(/itself/u);
  });

  it("refuses a cycle", () => {
    const linked = stage();
    linked.matches = linked.matches.map((match) =>
      match.id === "final" ? { ...match, previousMatches: [...semis] } : match,
    );
    expect(() => {
      assertBracketLinks("semi-1", [{ previousMatchId: "final", slot: 0, type: "loser" }], linked);
    }).toThrow(/cycle/u);
  });

  it("refuses a winner already sent to another match", () => {
    const linked = stage();
    linked.matches = linked.matches.map((match) =>
      match.id === "final" ? { ...match, previousMatches: [...semis] } : match,
    );
    expect(() => {
      assertBracketLinks("third", [{ previousMatchId: "semi-1", slot: 0, type: "winner" }], linked);
    }).toThrow(/already goes/u);
    expect(() => {
      assertBracketLinks(
        "third",
        [
          { previousMatchId: "semi-1", slot: 0, type: "loser" },
          { previousMatchId: "semi-2", slot: 1, type: "loser" },
        ],
        linked,
      );
    }).not.toThrow();
  });

  it("refuses two links on the same side", () => {
    expect(() => {
      assertBracketLinks(
        "final",
        [
          { previousMatchId: "semi-1", slot: 1, type: "winner" },
          { previousMatchId: "semi-2", slot: 1, type: "winner" },
        ],
        stage(),
      );
    }).toThrow(/same side/u);
  });

  it("sends the winner and the loser of one match to two different matches", () => {
    const linked = stage();
    linked.matches = linked.matches.map((match) =>
      match.id === "final"
        ? { ...match, previousMatches: [{ previousMatchId: "semi-1", type: "winner" as const }] }
        : match,
    );
    expect(() => {
      assertBracketLinks("third", [{ previousMatchId: "semi-1", slot: 0, type: "loser" }], linked);
    }).not.toThrow();
  });

  it("lets a match keep its own links when they are resent", () => {
    const linked = stage();
    linked.matches = linked.matches.map((match) =>
      match.id === "final" ? { ...match, previousMatches: [...semis] } : match,
    );
    expect(() => {
      assertBracketLinks("final", [...semis], linked);
    }).not.toThrow();
  });
});

describe("PandaScore bracket data", () => {
  const manual = {
    pandascoreId: null,
    source: "manual",
    tournament: { source: "manual" },
  } as const;

  it("accepts a manual match of a manual stage", () => {
    expect(() => {
      assertManualBracketMatch(manual);
    }).not.toThrow();
  });

  it("refuses a PandaScore match or a match of a PandaScore stage", () => {
    expect(() => {
      assertManualBracketMatch({ ...manual, pandascoreId: 12 });
    }).toThrow(/PandaScore/u);
    expect(() => {
      assertManualBracketMatch({ ...manual, source: "pandascore" });
    }).toThrow(/PandaScore/u);
    expect(() => {
      assertManualBracketMatch({ ...manual, tournament: { source: "pandascore" } });
    }).toThrow(/PandaScore/u);
  });
});

describe("empty single-elimination bracket", () => {
  it("builds two semifinals feeding a grand final for four teams", () => {
    expect(emptySingleEliminationBracket(4)).toStrictEqual([
      { name: "Semifinal 1", previousMatches: [] },
      { name: "Semifinal 2", previousMatches: [] },
      {
        name: "Grand Final",
        previousMatches: [
          { index: 0, slot: 0, type: "winner" },
          { index: 1, slot: 1, type: "winner" },
        ],
      },
    ]);
  });

  it("builds seven matches for eight teams, each round fed by the previous one", () => {
    const matches = emptySingleEliminationBracket(8);
    expect(matches.map((match) => match.name)).toStrictEqual([
      "Quarterfinal 1",
      "Quarterfinal 2",
      "Quarterfinal 3",
      "Quarterfinal 4",
      "Semifinal 1",
      "Semifinal 2",
      "Grand Final",
    ]);
    expect(matches[5]?.previousMatches).toStrictEqual([
      { index: 2, slot: 0, type: "winner" },
      { index: 3, slot: 1, type: "winner" },
    ]);
  });

  it("builds fifteen matches for sixteen teams", () => {
    expect(emptySingleEliminationBracket(16)).toHaveLength(15);
  });
});

const winnerOf = (previousMatchId: string) => ({ previousMatchId, type: "winner" as const });

describe("match sides", () => {
  const falcons = { id: "falcons" };
  const vitality = { id: "vitality" };

  it("reads up to two sides in order and refuses a third or a repeated participant", () => {
    expect(toMatchSides([])).toStrictEqual([null, null]);
    expect(toMatchSides(["falcons"])).toStrictEqual(["falcons", null]);
    expect(toMatchSides([null, "falcons"])).toStrictEqual([null, "falcons"]);
    expect(() => toMatchSides(["a", "b", "c"])).toThrow(/at most 2 sides/u);
    expect(() => toMatchSides(["a", "a"])).toThrow(/only play a match once/u);
  });

  it("puts a feeder without a slot on the first side without a participant or a link", () => {
    expect(assignBracketSlots(["falcons", null], [winnerOf("wr1-m1")])).toStrictEqual([
      { previousMatchId: "wr1-m1", slot: 1, type: "winner" },
    ]);
    expect(assignBracketSlots([null, null], [winnerOf("a"), winnerOf("b")])).toStrictEqual([
      { previousMatchId: "a", slot: 0, type: "winner" },
      { previousMatchId: "b", slot: 1, type: "winner" },
    ]);
    expect(
      assignBracketSlots([null, null], [winnerOf("a"), { ...winnerOf("b"), slot: 0 }]),
    ).toStrictEqual([
      { previousMatchId: "a", slot: 1, type: "winner" },
      { previousMatchId: "b", slot: 0, type: "winner" },
    ]);
    expect(assignBracketSlots(["falcons", "vitality"], [winnerOf("a")])).toStrictEqual([
      { previousMatchId: "a", slot: 0, type: "winner" },
    ]);
  });

  it("refuses a third feeder once both sides are linked", () => {
    expect(() =>
      assignBracketSlots([null, null], [winnerOf("a"), winnerOf("b"), winnerOf("c")]),
    ).toThrow(/one previous match per side/u);
  });

  it("fills the sides in the stored order", () => {
    expect(placeSides([falcons, vitality], false)).toStrictEqual([falcons, vitality]);
    expect(placeSides([vitality, falcons], false)).toStrictEqual([vitality, falcons]);
    expect(placeSides([falcons], false)).toStrictEqual([falcons, null]);
    expect(placeSides([], false)).toStrictEqual([null, null]);
  });

  it("keeps a lone participant on the second side when the first side is empty", () => {
    expect(placeSides([falcons], true)).toStrictEqual([null, falcons]);
  });
});
