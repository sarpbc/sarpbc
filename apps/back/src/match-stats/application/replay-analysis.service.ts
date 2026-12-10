import { ConflictError } from "../../common/domain/errors/conflict-error";
import {
  ANALYSIS_LEASE_MS,
  afterFailure,
  pairAnalysedPlayers,
  replayFileKey,
} from "../domain/replay-analysis";
import { requireEvent } from "./game-record";
import type {
  AnalysedPlayerStats,
  ReplayAnalysisResult,
  ReplayAnalysisStore,
  ReplayFiles,
  StatsCandidates,
} from "./ports";

const LEASE_LOST = "This job is no longer leased to the worker. Claim a new one.";

export const UNMATCHED_PLAYERS_ERROR =
  "The parsed replay has none of the players stored for this replay.";

export interface ReplayAnalysisClaim {
  jobId: string;
  leaseId: string;
  ballchasingId: string;
  leaseExpiresAt: Date;
  file: { kind: "stored" | "upload"; url: string };
}

export class ReplayAnalysisService {
  constructor(
    private readonly candidates: Pick<StatsCandidates, "eventExists">,
    private readonly store: ReplayAnalysisStore,
    private readonly files: ReplayFiles,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async progress(eventId: string) {
    await requireEvent(this.candidates, eventId);

    return await this.store.progress(eventId);
  }

  async queue(eventId: string, requeue: boolean) {
    await requireEvent(this.candidates, eventId);
    await this.store.queueEvent(eventId, requeue, this.now());

    return await this.store.progress(eventId);
  }

  async claim() {
    const job = await this.store.claim(this.now(), ANALYSIS_LEASE_MS);

    if (!job) {
      return null;
    }

    const key = replayFileKey(job.ballchasingId);
    const expiresIn = Math.ceil(ANALYSIS_LEASE_MS / 1000);

    return {
      ballchasingId: job.ballchasingId,
      file: job.fileStored
        ? { kind: "stored", url: await this.files.downloadUrl(key, expiresIn) }
        : { kind: "upload", url: await this.files.uploadUrl(key, expiresIn) },
      jobId: job.jobId,
      leaseExpiresAt: job.leaseExpiresAt,
      leaseId: job.leaseId,
    } satisfies ReplayAnalysisClaim;
  }

  async complete(jobId: string, leaseId: string, result: ReplayAnalysisResult) {
    const leased = await this.store.leased(jobId, leaseId);

    if (!leased) {
      throw new ConflictError(LEASE_LOST);
    }

    const pairs = pairAnalysedPlayers(leased.players, result.replay.players);

    const saved =
      pairs.size === 0
        ? await this.store.fail(
            jobId,
            leaseId,
            afterFailure(leased.attempts, false, this.now()),
            UNMATCHED_PLAYERS_ERROR,
            this.now(),
          )
        : await this.store.complete(
            jobId,
            leaseId,
            {
              durationSeconds: result.replay.durationSeconds,
              fileSize: result.fileSize,
              parserVersion: result.parserVersion,
              players: new Map<string, AnalysedPlayerStats>(pairs),
            },
            this.now(),
          );

    if (!saved) {
      throw new ConflictError(LEASE_LOST);
    }
  }

  async fail(jobId: string, leaseId: string, error: string, retryable: boolean) {
    const leased = await this.store.leased(jobId, leaseId);

    if (
      !leased ||
      !(await this.store.fail(
        jobId,
        leaseId,
        afterFailure(leased.attempts, retryable, this.now()),
        error,
        this.now(),
      ))
    ) {
      throw new ConflictError(LEASE_LOST);
    }
  }
}
