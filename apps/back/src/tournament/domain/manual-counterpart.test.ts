import { describe, expect, it } from "vitest";
import {
  PROPOSAL_CONFIDENCE,
  SAFE_CONFIDENCE,
  findManualCounterpart,
  scoreCandidate,
} from "./manual-counterpart";
import type { ManualCandidate, ProviderStage } from "./manual-counterpart";

const playoffTeams = ["kc", "g2", "bds", "falcons", "vitality", "furia", "geekay", "ssg"];
const groupTeams = [...playoffTeams, "m8", "spacestation", "nrg", "oxygen", "pwr", "dignitas"];

const kickOff = {
  beginAt: new Date("2027-01-15T14:00Z"),
  endAt: new Date("2027-01-18T20:00Z"),
  eventName: "RLCS Club Championship Kick-Off 2027",
  leagueId: "league-rlcs",
  leagueName: "RLCS",
  stageName: "Playoffs",
  teamIds: playoffTeams,
} satisfies ProviderStage;

const candidate = (overrides: Partial<ManualCandidate>) => ({
  beginAt: new Date("2027-01-15T00:00Z"),
  endAt: new Date("2027-01-18T00:00Z"),
  eventName: "RLCS Club Championship Kick-Off 2027",
  id: "manual-playoffs",
  leagueId: "league-rlcs-manual",
  leagueName: "RLCS",
  stageName: "Playoffs",
  teamIds: playoffTeams,
  ...overrides,
});

const groups = candidate({
  beginAt: new Date("2027-01-10T00:00Z"),
  id: "manual-groups",
  stageName: "Group Stage",
  teamIds: groupTeams,
});

describe(findManualCounterpart, () => {
  it("links the manual stage of an equivalent league with the same teams, ahead of its group stage", () => {
    const match = findManualCounterpart(kickOff, [candidate({}), groups]);

    expect(match).toMatchObject({
      best: { confidence: 1, id: "manual-playoffs", teamShare: 1 },
      kind: "safe",
    });
  });

  it("tolerates another naming of the event when the rosters agree", () => {
    const renamed = { ...kickOff, eventName: "RLCS 2027 Kick-Off LAN" };

    const match = findManualCounterpart(renamed, [candidate({})]);

    expect(match).toMatchObject({
      best: { confidence: 0.85, id: "manual-playoffs" },
      kind: "safe",
    });
  });

  it("links a manual stage without league on the same name when no side has a roster", () => {
    const stage = { ...kickOff, teamIds: [] };

    expect(
      findManualCounterpart(stage, [candidate({ leagueId: null, teamIds: [] })]),
    ).toMatchObject({ best: { confidence: 0.925, sameName: true, teamShare: null }, kind: "safe" });
  });

  it("proposes two equally good manual stages instead of choosing", () => {
    const match = findManualCounterpart(kickOff, [candidate({}), candidate({ id: "manual-copy" })]);

    expect(match).toStrictEqual({
      best: { confidence: 1, id: "manual-copy", sameName: true, teamShare: 1 },
      candidates: [
        { confidence: 1, id: "manual-copy", sameName: true, teamShare: 1 },
        { confidence: 1, id: "manual-playoffs", sameName: true, teamShare: 1 },
      ],
      kind: "ambiguous",
    });
  });

  it("proposes a manual stage sharing only half of the teams", () => {
    const half = candidate({
      teamIds: [...playoffTeams.slice(0, 4), "m8", "nrg", "pwr", "oxygen"],
    });

    const match = findManualCounterpart(kickOff, [half]);

    expect(match).toMatchObject({ best: { confidence: 0.775, teamShare: 0.5 }, kind: "ambiguous" });
    expect(match.kind === "ambiguous" && match.best.confidence).toBeLessThan(SAFE_CONFIDENCE);
  });

  it("proposes a close name without rosters rather than linking it", () => {
    const stage = { ...kickOff, eventName: "RLCS 2027 Kick-Off", teamIds: [] };

    expect(findManualCounterpart(stage, [candidate({ teamIds: [] })])).toMatchObject({
      kind: "ambiguous",
    });
  });

  it("ignores another league, other dates, another group or region and weak candidates", () => {
    const stage = {
      ...kickOff,
      eventName: "RLCS Club Championship MENA Kick-Off 2027",
      stageName: "Group B",
      teamIds: [],
    };

    expect(
      findManualCounterpart(stage, [
        candidate({ id: "league", leagueId: "league-other", leagueName: "Gamers8" }),
        candidate({
          beginAt: new Date("2027-02-10T00:00Z"),
          endAt: new Date("2027-02-11T00:00Z"),
          id: "late",
        }),
        candidate({ id: "group-a", stageName: "Group A", teamIds: [] }),
        candidate({
          eventName: "RLCS Club Championship EU Kick-Off 2027",
          id: "eu",
          stageName: "Group B",
        }),
        candidate({ eventName: "Spring Invitational", id: "other", teamIds: [] }),
        candidate({ beginAt: null, id: "undated" }),
      ]),
    ).toStrictEqual({ kind: "none" });
  });

  it("scores a stage outside the proposal threshold as nothing to review", () => {
    const scored = scoreCandidate(
      candidate({ eventName: "Spring Invitational", teamIds: ["m8"] }),
      kickOff,
    );

    expect(scored?.confidence).toBeLessThan(PROPOSAL_CONFIDENCE);
  });
});
