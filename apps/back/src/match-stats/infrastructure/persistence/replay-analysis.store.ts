import { randomUUID } from "node:crypto";
import { LockMode } from "@mikro-orm/core";
import type { QueryResult } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { mapSequentially } from "../../../common/application/sequentially";
import type { EventReplayAnalysis } from "@sarpbc/types";
import type {
  AnalysedPlayerStats,
  AnalysisCompletion,
  ReplayAnalysisStore,
} from "../../application/ports";
import { MAX_ANALYSIS_ATTEMPTS } from "../../domain/replay-analysis";
import type { AnalysisFailureOutcome } from "../../domain/replay-analysis";
import { MatchGamePlayer } from "./match-game-player.entity";
import { ReplayAnalysis } from "./replay-analysis.entity";

const FAILURES_SHOWN = 20;

export const ABANDONED_LEASE_ERROR =
  "The worker stopped answering on every attempt. Queue the event again to retry.";

const EVENT_REPLAYS = `from match_game_replay r
  join match_game g on g.id = r.game_id
  join match m on m.id = g.match_id
  join tournament t on t.id = m.tournament_id`;

const count = z.coerce.number().int().nonnegative();

const progressRows = z.array(
  z.object({
    done: count,
    failed: count,
    not_queued: count,
    queued: count,
    replays: count,
    running: count,
    stored_bytes: count,
    stored_files: count,
  }),
);

const failureRows = z.array(
  z.object({
    ballchasing_id: z.string(),
    error: z.string().nullable(),
    game_number: count,
    match_id: z.string(),
  }),
);

const claimRows = z.array(
  z.object({
    ballchasing_id: z.string(),
    file_stored: z.boolean(),
    id: z.string(),
  }),
);

const NOT_ANALYSED = {
  aerialTouches: null,
  averageBoost: null,
  averageSpeed: null,
  bigPads: null,
  demolitionsTaken: null,
  heatmap: null,
  kickoffFirstTouches: null,
  possessionSeconds: null,
  score: null,
  secondsBehindBall: null,
  secondsDefensiveThird: null,
  secondsInAir: null,
  secondsLastDefender: null,
  secondsOffensiveThird: null,
  secondsPlayed: null,
  secondsSupersonic: null,
  secondsZeroBoost: null,
  smallPads: null,
  stolenBigPads: null,
  touches: null,
} satisfies Record<keyof AnalysedPlayerStats, null>;

const columns = (stats: AnalysedPlayerStats) =>
  ({
    aerialTouches: stats.aerialTouches,
    averageBoost: stats.averageBoost,
    averageSpeed: stats.averageSpeed,
    bigPads: stats.bigPads,
    demolitionsTaken: stats.demolitionsTaken,
    heatmap: stats.heatmap,
    kickoffFirstTouches: stats.kickoffFirstTouches,
    possessionSeconds: stats.possessionSeconds,
    score: stats.score,
    secondsBehindBall: stats.secondsBehindBall,
    secondsDefensiveThird: stats.secondsDefensiveThird,
    secondsInAir: stats.secondsInAir,
    secondsLastDefender: stats.secondsLastDefender,
    secondsOffensiveThird: stats.secondsOffensiveThird,
    secondsPlayed: stats.secondsPlayed,
    secondsSupersonic: stats.secondsSupersonic,
    secondsZeroBoost: stats.secondsZeroBoost,
    smallPads: stats.smallPads,
    stolenBigPads: stats.stolenBigPads,
    touches: stats.touches,
  }) satisfies AnalysedPlayerStats;

export class MikroOrmReplayAnalysisStore implements ReplayAnalysisStore {
  constructor(private readonly em: EntityManager) {}

  async queueEvent(eventId: string, requeue: boolean, now: Date) {
    const connection = this.em.getConnection();

    const inserted = await connection.execute<QueryResult>(
      `insert into replay_analysis (replay_id, status, attempts, available_at, queued_at, file_stored)
      select r.id, 'queued', 0, ?, ?, false ${EVENT_REPLAYS}
      where t.event_id = ?
      on conflict (replay_id) do nothing`,
      [now, now, eventId],
      "run",
    );

    const reset = await connection.execute<QueryResult>(
      `update replay_analysis a set status = 'queued', attempts = 0, available_at = ?, queued_at = ?,
        lease_id = null, lease_expires_at = null, error = null
      ${EVENT_REPLAYS}
      where a.replay_id = r.id and t.event_id = ? and a.status in (${requeue ? "'failed', 'done'" : "'failed'"})`,
      [now, now, eventId],
      "run",
    );

    return inserted.affectedRows + reset.affectedRows;
  }

  async progress(eventId: string) {
    const connection = this.em.getConnection();

    const [row] = progressRows.parse(
      await connection.execute(
        `select count(r.id) as replays,
          count(r.id) filter (where a.id is null) as not_queued,
          count(a.id) filter (where a.status = 'queued') as queued,
          count(a.id) filter (where a.status = 'running') as running,
          count(a.id) filter (where a.status = 'done') as done,
          count(a.id) filter (where a.status = 'failed') as failed,
          count(a.id) filter (where a.file_stored) as stored_files,
          coalesce(sum(a.file_size) filter (where a.file_stored), 0) as stored_bytes
        ${EVENT_REPLAYS}
        left join replay_analysis a on a.replay_id = r.id
        where t.event_id = ?`,
        [eventId],
      ),
    );

    const failures = failureRows.parse(
      await connection.execute(
        `select r.ballchasing_id, m.id as match_id, g.number as game_number, a.error
        ${EVENT_REPLAYS}
        join replay_analysis a on a.replay_id = r.id
        where t.event_id = ? and a.status = 'failed'
        order by a.finished_at desc nulls last
        limit ${FAILURES_SHOWN}`,
        [eventId],
      ),
    );

    return {
      counts: {
        done: row?.done ?? 0,
        failed: row?.failed ?? 0,
        queued: row?.queued ?? 0,
        running: row?.running ?? 0,
      },
      failures: failures.map((failure) => ({
        ballchasingId: failure.ballchasing_id,
        error: failure.error ?? "",
        gameNumber: failure.game_number,
        matchId: failure.match_id,
      })),
      notQueued: row?.not_queued ?? 0,
      replays: row?.replays ?? 0,
      storedBytes: row?.stored_bytes ?? 0,
      storedFiles: row?.stored_files ?? 0,
    } satisfies EventReplayAnalysis;
  }

  async claim(now: Date, leaseMs: number) {
    const connection = this.em.getConnection();

    await connection.execute(
      `update replay_analysis set status = 'failed', error = ?, lease_id = null,
        lease_expires_at = null, finished_at = ?
      where status = 'running' and lease_expires_at < ? and attempts >= ?`,
      [ABANDONED_LEASE_ERROR, now, now, MAX_ANALYSIS_ATTEMPTS],
      "run",
    );

    const leaseId = randomUUID();
    const leaseExpiresAt = new Date(now.getTime() + leaseMs);

    // WARNING: skip locked rows so concurrent workers never lease the same job.
    const row = claimRows
      .parse(
        await connection.execute(
          `update replay_analysis a set status = 'running', attempts = a.attempts + 1,
          lease_id = ?, lease_expires_at = ?
        from match_game_replay r
        where r.id = a.replay_id and a.id = (
          select id from replay_analysis
          where (status = 'queued' and available_at <= ?)
            or (status = 'running' and lease_expires_at < ?)
          order by queued_at, id
          limit 1
          for update skip locked)
        returning a.id, a.file_stored, r.ballchasing_id`,
          [leaseId, leaseExpiresAt, now, now],
        ),
      )
      .at(0);

    return row === undefined
      ? null
      : {
          ballchasingId: row.ballchasing_id,
          fileStored: row.file_stored,
          jobId: row.id,
          leaseExpiresAt,
          leaseId,
        };
  }

  async leased(jobId: string, leaseId: string) {
    const job = await this.em.findOne(
      ReplayAnalysis,
      { id: jobId, leaseId, status: "running" },
      { populate: ["replay.players"] },
    );

    return job
      ? {
          attempts: job.attempts,
          players: job.replay.players
            .getItems()
            .map(({ id, name, platformId }) => ({ id, name, platformId })),
        }
      : null;
  }

  async complete(jobId: string, leaseId: string, completion: AnalysisCompletion, now: Date) {
    return await this.em.transactional(async (em) => {
      const job = await em.findOne(
        ReplayAnalysis,
        { id: jobId, leaseId, status: "running" },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );

      if (!job) {
        return false;
      }

      await em.nativeUpdate(MatchGamePlayer, { replay: job.replay }, NOT_ANALYSED);

      await mapSequentially([...completion.players], async ([rowId, stats]) => {
        await em.nativeUpdate(MatchGamePlayer, { id: rowId, replay: job.replay }, columns(stats));
      });

      em.assign(job, {
        durationSeconds: completion.durationSeconds,
        error: null,
        fileSize: completion.fileSize,
        fileStored: true,
        finishedAt: now,
        leaseExpiresAt: null,
        leaseId: null,
        parserVersion: completion.parserVersion,
        status: "done",
      });

      return true;
    });
  }

  async fail(
    jobId: string,
    leaseId: string,
    outcome: AnalysisFailureOutcome,
    error: string,
    now: Date,
  ) {
    const changes =
      outcome.status === "queued"
        ? { availableAt: outcome.availableAt, status: outcome.status }
        : { finishedAt: now, status: outcome.status };

    const updated = await this.em.nativeUpdate(
      ReplayAnalysis,
      { id: jobId, leaseId, status: "running" },
      { ...changes, error, leaseExpiresAt: null, leaseId: null },
    );

    return updated > 0;
  }
}
