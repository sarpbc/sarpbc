import { z } from "zod";
import { HEATMAP_CELLS } from "../../../domain/heatmap";

const seconds = z
  .number()
  .nonnegative()
  .max(24 * 60 * 60);

const tally = z.number().int().nonnegative().max(100_000);

const heatmap = z
  .array(
    z
      .number()
      .int()
      .nonnegative()
      .max(24 * 60 * 60 * 10),
  )
  .length(HEATMAP_CELLS);

const analysedPlayer = z.strictObject({
  aerialTouches: tally,
  averageBoost: z.number().min(0).max(100),
  averageSpeed: z.number().nonnegative().max(10_000),
  bigPads: tally,
  demolitionsTaken: tally,
  heatmap,
  kickoffFirstTouches: tally,
  name: z.string().max(200),
  platform: z.string().max(40),
  platformId: z.string().min(1).max(200).nullable(),
  possessionSeconds: seconds,
  score: z.number().int().min(-100_000).max(100_000),
  secondsBehindBall: seconds,
  secondsDefensiveThird: seconds,
  secondsInAir: seconds,
  secondsLastDefender: seconds,
  secondsOffensiveThird: seconds,
  secondsPlayed: seconds,
  secondsSupersonic: seconds,
  secondsZeroBoost: seconds,
  smallPads: tally,
  stolenBigPads: tally,
  team: z.union([z.literal(0), z.literal(1)]),
  touches: tally,
});

export const ReplayAnalysisResultDto = z.strictObject({
  fileSize: z
    .number()
    .int()
    .positive()
    .max(200 * 1024 * 1024),
  leaseId: z.uuid(),
  parserVersion: z.number().int().positive(),
  replay: z.strictObject({
    blueGoals: tally,
    durationSeconds: seconds,
    orangeGoals: tally,
    players: z.array(analysedPlayer).max(16),
    rocketLeagueId: z.string().max(200).nullable(),
  }),
});

export type ReplayAnalysisResultInput = z.infer<typeof ReplayAnalysisResultDto>;

export const ReplayAnalysisFailureDto = z.strictObject({
  error: z.string().trim().min(1).max(500),
  leaseId: z.uuid(),
  retryable: z.boolean(),
});

export type ReplayAnalysisFailureInput = z.infer<typeof ReplayAnalysisFailureDto>;

export const queueReplayAnalysisFields = {
  reanalyse: z.boolean().default(false),
};

export const QueueReplayAnalysisDto = z.strictObject(queueReplayAnalysisFields);

export type QueueReplayAnalysisInput = z.infer<typeof QueueReplayAnalysisDto>;
