import { describe, expect, it } from "vitest";
import {
  assertPandascoreSyncAllowed,
  assertPandascoreUpsertAllowed,
  assertTournamentUpdateAllowed,
  claimForPandascore,
} from "./tournament-source";
import type { TournamentStaffField } from "./tournament";

describe("tournament source", () => {
  it("edits start.gg tournaments like manual ones", () => {
    expect(() => {
      assertTournamentUpdateAllowed("startgg", { eventId: "e2", teamIds: [] });
    }).not.toThrow();
  });

  it("never pulls PandaScore into a start.gg tournament", () => {
    expect(() => {
      assertPandascoreSyncAllowed("startgg");
    }).toThrow("Cannot sync a startgg");
    expect(() => {
      assertPandascoreUpsertAllowed({ id: "t1", source: "startgg" }, 42);
    }).toThrow("source=startgg");
  });

  it("leaves the event, participants and bracket of a PandaScore tournament to the sync", () => {
    expect(() => {
      assertTournamentUpdateAllowed("pandascore", {});
    }).not.toThrow();
    expect(() => {
      assertTournamentUpdateAllowed("pandascore", { hasBracket: true, teamIds: [] });
    }).toThrow("Remove teamIds, hasBracket");
  });

  it("claims a manual tournament for PandaScore and keeps its end date as a correction", () => {
    const staffFields: TournamentStaffField[] = [];

    const tournament = {
      endAt: new Date("2025-03-02T00:00Z"),
      id: "t1",
      pandascoreId: null,
      source: "manual" as const,
      staffFields,
    };

    claimForPandascore(tournament, 42, null);
    expect(tournament).toMatchObject({
      pandascoreId: 42,
      source: "pandascore",
      staffFields: ["endAt"],
    });
  });

  it("refuses to claim a synced or start.gg tournament", () => {
    const base = { endAt: null, id: "t1", pandascoreId: null, staffFields: [] };
    expect(() => {
      claimForPandascore({ ...base, source: "startgg" }, 42, null);
    }).toThrow("source=startgg");
    expect(() => {
      claimForPandascore({ ...base, source: "pandascore" }, 42, null);
    }).toThrow("source=pandascore");
  });
});
