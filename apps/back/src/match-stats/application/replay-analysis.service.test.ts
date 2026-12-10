import { describe, expect, it } from "vitest";
import type { EventReplayAnalysis } from "@sarpbc/types";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { HEATMAP_CELLS } from "../domain/heatmap";
import type { AnalysisFailureOutcome } from "../domain/replay-analysis";
import { ReplayAnalysisService, UNMATCHED_PLAYERS_ERROR } from "./replay-analysis.service";
import type {
  AnalysedPlayer,
  AnalysisCompletion,
  ClaimedAnalysis,
  LeasedAnalysis,
  ReplayAnalysisStore,
} from "./ports";

const now = new Date("2026-12-10T12:00:00.000Z");

const progress = {
  counts: { done: 0, failed: 0, queued: 1, running: 0 },
  failures: [],
  notQueued: 0,
  replays: 1,
  storedBytes: 0,
  storedFiles: 0,
} satisfies EventReplayAnalysis;

const analysed = (name: string, platformId: string | null) =>
  ({
    aerialTouches: 3,
    averageBoost: 41.5,
    averageSpeed: 1450.2,
    bigPads: 9,
    demolitionsTaken: 1,
    heatmap: Array.from({ length: HEATMAP_CELLS }, () => 0),
    kickoffFirstTouches: 2,
    name,
    platform: "epic",
    platformId,
    possessionSeconds: 40.1,
    score: 420,
    secondsBehindBall: 210,
    secondsDefensiveThird: 140,
    secondsInAir: 35,
    secondsLastDefender: 100,
    secondsOffensiveThird: 70,
    secondsPlayed: 300,
    secondsSupersonic: 45,
    secondsZeroBoost: 25,
    smallPads: 30,
    stolenBigPads: 2,
    team: 0,
    touches: 36,
  }) satisfies AnalysedPlayer;

const result = (players: AnalysedPlayer[]) => ({
  fileSize: 2_000_000,
  parserVersion: 1,
  replay: {
    blueGoals: 3,
    durationSeconds: 305.2,
    orangeGoals: 1,
    players,
    rocketLeagueId: "ABC",
  },
});

const memoryStore = (claimed: ClaimedAnalysis | null, leased: LeasedAnalysis | null) => {
  const completions: AnalysisCompletion[] = [];
  const failures: { outcome: AnalysisFailureOutcome; error: string }[] = [];
  const queued: [string, boolean][] = [];

  const store: ReplayAnalysisStore = {
    claim: async () => await Promise.resolve(claimed),
    complete: async (_jobId, leaseId, completion) => {
      completions.push(completion);

      return await Promise.resolve(leaseId === "lease-1");
    },
    fail: async (_jobId, leaseId, outcome, error) => {
      failures.push({ error, outcome });

      return await Promise.resolve(leaseId === "lease-1");
    },
    leased: async (_jobId, leaseId) => await Promise.resolve(leaseId === "lease-1" ? leased : null),
    progress: async () => await Promise.resolve(progress),
    queueEvent: async (eventId, requeue) => {
      queued.push([eventId, requeue]);

      return await Promise.resolve(1);
    },
  };

  return { completions, failures, queued, store };
};

const files = {
  downloadUrl: async (key: string) => await Promise.resolve(`https://r2.test/get/${key}`),
  uploadUrl: async (key: string) => await Promise.resolve(`https://r2.test/put/${key}`),
};

const claimed = (fileStored: boolean) => ({
  ballchasingId: "bc-1",
  fileStored,
  jobId: "job-1",
  leaseExpiresAt: new Date("2026-12-10T13:00:00.000Z"),
  leaseId: "lease-1",
});

const leased = {
  attempts: 1,
  players: [
    { id: "row-zen", name: "zen", platformId: "epic-zen" },
    { id: "row-vatira", name: "Vatira", platformId: null },
  ],
};

const setup = (claim: ClaimedAnalysis | null = claimed(false), eventExists = true) => {
  const memory = memoryStore(claim, leased);

  const service = new ReplayAnalysisService(
    { eventExists: async () => await Promise.resolve(eventExists) },
    memory.store,
    files,
    () => now,
  );

  return { ...memory, service };
};

describe(ReplayAnalysisService, () => {
  it("hands a new replay's upload link and a stored replay's download link", async () => {
    await expect(setup(claimed(false)).service.claim()).resolves.toMatchObject({
      ballchasingId: "bc-1",
      file: { kind: "upload", url: "https://r2.test/put/replays/bc-1.replay" },
      jobId: "job-1",
      leaseId: "lease-1",
    });
    await expect(setup(claimed(true)).service.claim()).resolves.toMatchObject({
      file: { kind: "stored", url: "https://r2.test/get/replays/bc-1.replay" },
    });
    await expect(setup(null).service.claim()).resolves.toBeNull();
  });

  it("stores the measured stats on the paired rows", async () => {
    const { completions, service } = setup();

    await service.complete(
      "job-1",
      "lease-1",
      result([analysed("zen renamed", "epic-zen"), analysed("Vatira", "epic-vat")]),
    );

    const [completion] = completions;
    expect(completion).toMatchObject({ durationSeconds: 305.2, fileSize: 2_000_000 });
    expect([...completion.players.keys()]).toStrictEqual(["row-zen", "row-vatira"]);
    expect(completion.players.get("row-zen")).toMatchObject({ touches: 36 });
  });

  it("fails the job for good when no parsed player matches the stored ones", async () => {
    const { completions, failures, service } = setup();

    await service.complete("job-1", "lease-1", result([analysed("stranger", "epic-x")]));

    expect(completions).toStrictEqual([]);
    expect(failures).toStrictEqual([
      { error: UNMATCHED_PLAYERS_ERROR, outcome: { status: "failed" } },
    ]);
  });

  it("retries a retryable failure and refuses a lost lease", async () => {
    const { failures, service } = setup();

    await service.fail("job-1", "lease-1", "Ballchasing could not be reached.", true);
    expect(failures).toStrictEqual([
      {
        error: "Ballchasing could not be reached.",
        outcome: { availableAt: new Date("2026-12-10T12:05:00.000Z"), status: "queued" },
      },
    ]);

    await expect(service.fail("job-1", "lease-old", "late", true)).rejects.toThrow(ConflictError);
    await expect(service.complete("job-1", "lease-old", result([]))).rejects.toThrow(ConflictError);
  });

  it("queues an event's replays and refuses an unknown event", async () => {
    const { queued, service } = setup();

    await expect(service.queue("e1", true)).resolves.toStrictEqual(progress);
    expect(queued).toStrictEqual([["e1", true]]);

    await expect(setup(null, false).service.progress("gone")).rejects.toThrow(NotFoundError);
  });
});
