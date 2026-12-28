import { describe, expect, it } from "vitest";
import {
  assertPandascoreSyncAllowed,
  assertPandascoreUpsertAllowed,
  claimForPandascore,
  claimMatchForPandascore,
} from "./tournament-source";
import type { MatchStaffField } from "./match";
import type { TournamentStaffField } from "./tournament";

describe("tournament source", () => {
  it("never pulls PandaScore into a start.gg tournament", () => {
    expect(() => {
      assertPandascoreSyncAllowed("startgg");
    }).toThrow("Cannot sync a startgg");
    expect(() => {
      assertPandascoreUpsertAllowed({ id: "t1", source: "startgg" }, 42);
    }).toThrow("source=startgg");
  });

  it("claims a manual tournament for PandaScore and keeps its end date as a correction", () => {
    const staffFields: TournamentStaffField[] = [];

    const tournament = {
      endAt: new Date("2025-03-02T00:00Z"),
      hasBracket: true,
      id: "t1",
      pandascoreId: null,
      source: "manual" as const,
      staffFields,
    };

    claimForPandascore(tournament, 42, null);
    expect(tournament).toMatchObject({
      pandascoreId: 42,
      source: "pandascore",
      staffFields: ["endAt", "hasBracket"],
    });
  });

  it("claims a manual match and keeps its name, sides and bracket links", () => {
    const staffFields: MatchStaffField[] = [];
    const match = { pandascoreId: null, source: "manual" as const, staffFields };

    claimMatchForPandascore(match, 7);

    expect(match).toStrictEqual({
      pandascoreId: 7,
      source: "pandascore",
      staffFields: ["bracket", "name", "participants"],
    });
    expect(() => {
      claimMatchForPandascore(match, 8);
    }).toThrow("source=pandascore");
  });

  it("keeps a manual winner when the stage is claimed for PandaScore", () => {
    const staffFields: TournamentStaffField[] = [];

    const tournament = {
      endAt: null,
      hasBracket: false,
      id: "t1",
      pandascoreId: null,
      source: "manual" as const,
      staffFields,
      winner: { id: "vitality" },
    };

    claimForPandascore(tournament, 42, new Date("2025-03-02T00:00:00Z"));

    expect(tournament).toMatchObject({
      pandascoreId: 42,
      source: "pandascore",
      staffFields: ["winner"],
    });
  });

  it("refuses to claim a synced or start.gg tournament", () => {
    const base = { endAt: null, hasBracket: false, id: "t1", pandascoreId: null, staffFields: [] };
    expect(() => {
      claimForPandascore({ ...base, source: "startgg" }, 42, null);
    }).toThrow("source=startgg");
    expect(() => {
      claimForPandascore({ ...base, source: "pandascore" }, 42, null);
    }).toThrow("source=pandascore");
  });
});
