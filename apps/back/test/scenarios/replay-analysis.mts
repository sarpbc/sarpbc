import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { AnalysedPlayerStats } from "../../src/match-stats/application/ports.ts";
import { HEATMAP_CELLS } from "../../src/match-stats/domain/heatmap.ts";
import type { Orm, Request } from "./support.mts";

interface ReplayAnalysisContext {
  orm: Orm;
  request: Request;
  staffCookie: string;
  memberCookie: string;
  matchId: string;
  tournamentId: string;
  playerId: string;
  eventId: string;
  /** The only stored replay so far, with a linked blue player named "KC Veteran". */
  ballchasingId: string;
}

const progress = z.object({
  counts: z.object({
    done: z.number(),
    failed: z.number(),
    queued: z.number(),
    running: z.number(),
  }),
  failures: z.array(z.looseObject({ ballchasingId: z.string(), error: z.string() })),
  notQueued: z.number(),
  replays: z.number(),
  storedBytes: z.number(),
  storedFiles: z.number(),
});

const measured = {
  aerialTouches: 2,
  averageBoost: 38.5,
  averageSpeed: 1420.5,
  bigPads: 8,
  demolitionsTaken: 1,
  heatmap: Array.from({ length: HEATMAP_CELLS }, (_, cell) => (cell === 0 ? 3000 : 0)),
  kickoffFirstTouches: 1,
  possessionSeconds: 52.5,
  score: 380,
  secondsBehindBall: 190.5,
  secondsDefensiveThird: 130.5,
  secondsInAir: 30.5,
  secondsLastDefender: 95.5,
  secondsOffensiveThird: 60.5,
  secondsPlayed: 300,
  secondsSupersonic: 40.5,
  secondsZeroBoost: 20.5,
  smallPads: 25,
  stolenBigPads: 3,
  touches: 31,
} satisfies AnalysedPlayerStats;

const heatmap = z.object({ cells: z.array(z.number()), seconds: z.number() });

const matchHeatmaps = z.object({
  games: z.array(
    z.object({
      number: z.number(),
      players: z.array(z.looseObject({ heatmap, name: z.string(), side: z.string() })),
    }),
  ),
});

const playerHeatmap = z.object({ games: z.number(), heatmap: heatmap.nullable() });

const verifyHeatmaps = async ({
  request,
  matchId,
  playerId,
  tournamentId,
}: Pick<ReplayAnalysisContext, "request" | "matchId" | "playerId" | "tournamentId">) => {
  const matchResponse = await request("GET", `/matches/${matchId}/heatmaps`);
  const match = matchResponse.json(matchHeatmaps);
  const [game] = match.games;

  assert.equal(match.games.length, 1);
  assert.deepEqual(
    game?.players.map(({ name, side }) => [name, side]),
    [["KC Veteran", "blue"]],
    "only analysed rows have a heatmap",
  );
  assert.equal(game?.players[0]?.heatmap.seconds, 300);
  assert.equal(game?.players[0]?.heatmap.cells[0], 3000);

  const read = async (query: string) => {
    const response = await request("GET", `/player/${playerId}/heatmap${query}`);

    return response.json(playerHeatmap);
  };

  const stage = await read(`?stage=${tournamentId}`);

  assert.equal(stage.games, 1);
  assert.equal(stage.heatmap?.cells[0], 3000);
  assert.deepEqual(await read(`?stage=${randomUUID()}`), { games: 0, heatmap: null });

  const career = await read("");

  assert.equal(career.games, 1, "the career counts the analysed game");

  await request(
    "GET",
    `/player/${playerId}/heatmap?stage=${tournamentId}&event=${randomUUID()}`,
    undefined,
    undefined,
    400,
  );
};

/** The replay worker's queue: leases, completion, failure, requeue and abandoned leases. */
export const verifyReplayAnalysis = async ({
  orm,
  request,
  staffCookie,
  memberCookie,
  eventId,
  ballchasingId,
  matchId,
  tournamentId,
  playerId,
}: ReplayAnalysisContext) => {
  const { MikroOrmReplayAnalysisStore, ABANDONED_LEASE_ERROR } =
    await import("../../src/match-stats/infrastructure/persistence/replay-analysis.store.ts");

  const { MatchGamePlayer } =
    await import("../../src/match-stats/infrastructure/persistence/match-game-player.entity.ts");

  const { MAX_ANALYSIS_ATTEMPTS } = await import("../../src/match-stats/domain/replay-analysis.ts");

  const store = () => new MikroOrmReplayAnalysisStore(orm.em.fork());
  const url = `/events/${eventId}/replay-analysis`;

  const readProgress = async () => {
    const response = await request("GET", url, undefined, staffCookie);

    return response.json(progress);
  };

  const queue = async (reanalyse?: boolean) => {
    const response = await request("POST", url, { reanalyse }, staffCookie, 202);

    return response.json(progress);
  };

  await request("POST", "/replay-analysis/claim", undefined, undefined, 401);
  await request("POST", "/replay-analysis/claim", undefined, undefined, 401, {
    authorization: "Bearer not-the-token",
  });
  await request("GET", url, undefined, memberCookie, 403);

  const queued = await readProgress();
  assert.deepEqual(queued.counts, { done: 0, failed: 0, queued: 1, running: 0 });
  assert.equal(queued.notQueued, 0, "a saved game queues its replays");

  const now = new Date();
  const lease = await store().claim(now, 60_000);
  assert.ok(lease, "the queued replay is leased");
  assert.equal(lease.ballchasingId, ballchasingId);
  assert.equal(lease.fileStored, false);
  assert.equal(await store().claim(now, 60_000), null, "a leased job is not leased twice");

  const leased = await store().leased(lease.jobId, lease.leaseId);
  assert.ok(leased);
  assert.equal(leased.attempts, 1);
  assert.equal(await store().leased(lease.jobId, randomUUID()), null);

  const veteran = leased.players.find((player) => player.name === "KC Veteran");
  assert.ok(veteran);
  assert.equal(
    await store().complete(
      lease.jobId,
      randomUUID(),
      { durationSeconds: 1, fileSize: 1, parserVersion: 1, players: new Map() },
      now,
    ),
    false,
    "a lost lease cannot complete",
  );
  assert.ok(
    await store().complete(
      lease.jobId,
      lease.leaseId,
      {
        durationSeconds: 305.5,
        fileSize: 1_800_000,
        parserVersion: 1,
        players: new Map([[veteran.id, measured]]),
      },
      now,
    ),
  );

  const rows = await orm.em
    .fork()
    .findAll(MatchGamePlayer, { where: { replay: { ballchasingId } } });

  const analysed = rows.find((row) => row.id === veteran.id);
  const unpaired = rows.find((row) => row.id !== veteran.id);

  assert.equal(analysed?.touches, 31);
  assert.equal(analysed?.possessionSeconds, 52.5);
  assert.equal(unpaired?.touches, null, "a row without a parsed player stays unanalysed");

  await verifyHeatmaps({ matchId, playerId, request, tournamentId });

  const done = await readProgress();
  assert.deepEqual(done.counts, { done: 1, failed: 0, queued: 0, running: 0 });
  assert.equal(done.storedFiles, 1);
  assert.equal(done.storedBytes, 1_800_000);

  const requeued = await queue(true);
  assert.deepEqual(requeued.counts, { done: 0, failed: 0, queued: 1, running: 0 });

  const again = await store().claim(new Date(), 60_000);
  assert.ok(again);
  assert.equal(again.fileStored, true, "a reanalysis reads the stored file");
  assert.ok(
    await store().fail(again.jobId, again.leaseId, { status: "failed" }, "Unreadable replay.", now),
  );

  const failed = await readProgress();
  assert.deepEqual(failed.counts, { done: 0, failed: 1, queued: 0, running: 0 });
  assert.deepEqual(
    failed.failures.map((failure) => [failure.ballchasingId, failure.error]),
    [[ballchasingId, "Unreadable replay."]],
  );

  await queue();

  const retried = await store().claim(new Date(), 60_000);
  assert.ok(retried, "queueing again retries a failed replay");

  await orm.em
    .fork()
    .getConnection()
    .execute("update replay_analysis set attempts = ? where id = ?", [
      MAX_ANALYSIS_ATTEMPTS,
      retried.jobId,
    ]);
  assert.equal(
    await store().claim(new Date(Date.now() + 120_000), 60_000),
    null,
    "an expired lease that used every attempt is not leased again",
  );

  const abandoned = await readProgress();
  assert.deepEqual(abandoned.counts, { done: 0, failed: 1, queued: 0, running: 0 });
  assert.equal(abandoned.failures[0]?.error, ABANDONED_LEASE_ERROR);
};
