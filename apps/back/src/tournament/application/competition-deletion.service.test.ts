import { beforeEach, describe, expect, it } from "vitest";
import type { CompetitionDeletionSummary } from "@sarpbc/types";
import {
  competitionScope,
  deletionWriter,
  eventWriter,
  exclusionWriter,
} from "../../../test/competition-doubles";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { DeletionEvent, DeletionStage } from "../domain/competition-deletion";
import type { PandascoreExclusionEntry } from "../domain/pandascore-exclusion";
import { CompetitionAfterCommit } from "./after-commit";
import { CompetitionDeletionService } from "./competition-deletion.service";
import { recordingDiagnostics, recordingEvents } from "./ports.test-utils";

const stage = (id: string, fields: Partial<DeletionStage> = {}) =>
  ({ id, name: id, pandascoreId: null, source: "manual", ...fields }) satisfies DeletionStage;

const summary = (fields: Partial<CompetitionDeletionSummary>) =>
  ({
    awards: 0,
    circuitEntries: 0,
    comments: 0,
    events: 0,
    gameStats: 0,
    games: 0,
    lineups: 0,
    matches: 0,
    participants: 0,
    picks: 0,
    prizes: 0,
    replays: 0,
    stages: 0,
    statsImports: 0,
    streams: 0,
    viewerships: 0,
    ...fields,
  }) satisfies CompetitionDeletionSummary;

describe(CompetitionDeletionService, () => {
  let events: Map<string, DeletionEvent>;
  let matchesByStage: Map<string, string[]>;
  let log: string[];
  let exclusions: PandascoreExclusionEntry[];
  let summaries: { stageIds: readonly string[]; eventId: string | null }[];
  let service: CompetitionDeletionService;

  const eventOfStage = async (id: string) =>
    [...events.values()].find(({ stages }) => stages.some((s) => s.id === id)) ?? null;

  const reads = {
    event: async (id: string) => events.get(id) ?? null,
    eventOfStage,
    summary: async (scope: { stageIds: readonly string[]; eventId: string | null }) => {
      summaries.push(scope);

      return summary({ matches: 46, stages: scope.stageIds.length });
    },
  };

  const step = (name: string) => async (ids: readonly string[]) => {
    log.push(`${name} ${ids.join(",")}`);
  };

  beforeEach(() => {
    log = [];
    exclusions = [];
    summaries = [];
    events = new Map([
      [
        "kickoff",
        {
          id: "kickoff",
          name: "RLCS 2027 Kick-Off LAN",
          pandascoreSerieId: null,
          stages: [stage("swiss"), stage("playoffs")],
        },
      ],
      [
        "kickoff-2",
        {
          id: "kickoff-2",
          name: "RLCS 2027 Kick-Off LAN",
          pandascoreSerieId: 900,
          stages: [
            stage("ps-playoffs", { name: "Playoffs", pandascoreId: 42, source: "pandascore" }),
          ],
        },
      ],
    ]);
    matchesByStage = new Map([
      ["swiss", ["swiss-r1"]],
      ["playoffs", ["upper-final", "lower-final", "grand-final"]],
      ["ps-playoffs", []],
    ]);

    const scope = competitionScope({
      comments: {
        deleteForMatch: async (id) => {
          log.push(`comments ${id}`);
        },
      },
      deletions: deletionWriter({
        event: reads.event,
        eventOfStage,
        matchIds: async (stageIds) => stageIds.flatMap((id) => matchesByStage.get(id) ?? []),
        removeAwards: step("awards"),
        removeBracketLinks: step("bracket links"),
        removeMatchResults: step("results"),
        removeMatches: step("matches"),
        removeParticipants: step("participants"),
        removePicks: step("picks"),
        removePrizes: step("prizes"),
        removeStages: step("stages"),
      }),
      events: eventWriter({
        remove: async (id) => {
          log.push(`event ${id}`);
        },
      }),
      exclusions: exclusionWriter({
        add: async (entry) => {
          exclusions.push(entry);
        },
      }),
    });

    service = new CompetitionDeletionService(
      reads,
      {
        run: async (work) => {
          const result = await work(scope);
          log.push("commit");

          return result;
        },
      },
      new CompetitionAfterCommit(
        {
          invalidateTournament: async (id) => {
            log.push(`invalidate ${id}`);
          },
        },
        recordingEvents(),
        recordingDiagnostics(),
      ),
    );
  });

  it("deletes a stage in an order no foreign key blocks and keeps its event", async () => {
    const deletion = await service.delete({ id: "playoffs", kind: "tournament" }, "staff");

    expect(deletion).toStrictEqual({ eventId: "kickoff", removedEvent: false });
    expect(log).toStrictEqual([
      "comments upper-final",
      "comments lower-final",
      "comments grand-final",
      "bracket links upper-final,lower-final,grand-final",
      "results upper-final,lower-final,grand-final",
      "picks upper-final,lower-final,grand-final",
      "matches upper-final,lower-final,grand-final",
      "awards playoffs",
      "prizes playoffs",
      "participants playoffs",
      "stages playoffs",
      "commit",
      "invalidate playoffs",
    ]);
    expect(exclusions).toStrictEqual([]);
  });

  it("deletes every stage of an event, then the event, in one transaction", async () => {
    const deletion = await service.delete({ id: "kickoff", kind: "event" }, "staff");

    expect(deletion).toStrictEqual({ eventId: "kickoff", removedEvent: true });
    expect(log).toStrictEqual([
      "comments swiss-r1",
      "comments upper-final",
      "comments lower-final",
      "comments grand-final",
      "bracket links swiss-r1,upper-final,lower-final,grand-final",
      "results swiss-r1,upper-final,lower-final,grand-final",
      "picks swiss-r1,upper-final,lower-final,grand-final",
      "matches swiss-r1,upper-final,lower-final,grand-final",
      "awards swiss,playoffs",
      "prizes swiss,playoffs",
      "participants swiss,playoffs",
      "stages swiss,playoffs",
      "event kickoff",
      "commit",
      "invalidate swiss",
      "invalidate playoffs",
    ]);
  });

  it("removes the event with its last stage and excludes a PandaScore stage from the sync", async () => {
    const deletion = await service.delete({ id: "ps-playoffs", kind: "tournament" }, "staff");

    expect(deletion).toStrictEqual({ eventId: "kickoff-2", removedEvent: true });
    expect(log).toContain("event kickoff-2");
    expect(exclusions).toStrictEqual([
      { excludedById: "staff", kind: "tournament", name: "Playoffs", pandascoreId: 42 },
    ]);
  });

  it("excludes the serie and each PandaScore stage of a deleted event", async () => {
    await service.delete({ id: "kickoff-2", kind: "event" }, "staff");

    expect(exclusions).toStrictEqual([
      { excludedById: "staff", kind: "serie", name: "RLCS 2027 Kick-Off LAN", pandascoreId: 900 },
      { excludedById: "staff", kind: "tournament", name: "Playoffs", pandascoreId: 42 },
    ]);
  });

  it("deletes a duplicate stage without excluding it from the sync", async () => {
    const deletion = await service.deleteStageWithoutExclusion("ps-playoffs");

    expect(deletion).toStrictEqual({ eventId: "kickoff-2", removedEvent: true });
    expect(log).toContain("stages ps-playoffs");
    expect(exclusions).toStrictEqual([]);
  });

  it("previews a stage, counting its event only when it is the last stage", async () => {
    await expect(service.preview({ id: "playoffs", kind: "tournament" })).resolves.toStrictEqual({
      excludedFromSync: false,
      name: "playoffs",
      summary: summary({ matches: 46, stages: 1 }),
    });
    await expect(service.preview({ id: "ps-playoffs", kind: "tournament" })).resolves.toMatchObject(
      { excludedFromSync: true, name: "Playoffs" },
    );
    await service.preview({ id: "kickoff", kind: "event" });

    expect(summaries).toStrictEqual([
      { eventId: null, stageIds: ["playoffs"] },
      { eventId: "kickoff-2", stageIds: ["ps-playoffs"] },
      { eventId: "kickoff", stageIds: ["swiss", "playoffs"] },
    ]);
    expect(log).toStrictEqual([]);
  });

  it("refuses to propose deleting a start.gg stage or an event holding one", async () => {
    events.set("open", {
      id: "open",
      name: "Community Open",
      pandascoreSerieId: null,
      stages: [stage("bracket", { source: "startgg" })],
    });

    await expect(
      service.requireProposable({ id: "bracket", kind: "tournament" }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    await expect(service.requireProposable({ id: "open", kind: "event" })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    await expect(
      service.requireProposable({ id: "kickoff", kind: "event" }),
    ).resolves.toMatchObject({ matches: 46, stages: 2 });
  });

  it("reports a missing stage or event", async () => {
    await expect(
      service.delete({ id: "missing", kind: "tournament" }, "staff"),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.preview({ id: "missing", kind: "event" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(log).toStrictEqual([]);
  });
});
