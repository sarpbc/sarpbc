import type { ReplaySummary } from "../domain/replay-matching";
import type { BallchasingSource, ReplayStats } from "./ports";

export class FakeBallchasing implements BallchasingSource {
  readonly groupCalls: string[] = [];
  readonly statsCalls: string[] = [];
  groupFailure: Error | null = null;

  constructor(
    private readonly replays: ReplaySummary[] = [],
    readonly outcomes = new Map<string, ReplayStats | Error | null>(),
  ) {}

  async groupReplays(groupId: string) {
    this.groupCalls.push(groupId);

    if (this.groupFailure) {
      throw this.groupFailure;
    }

    return this.replays;
  }

  async replayStats(replayId: string) {
    this.statsCalls.push(replayId);

    const outcome = this.outcomes.get(replayId);

    if (outcome === undefined) {
      throw new Error(`Unknown replay ${replayId}`);
    }

    if (outcome instanceof Error) {
      throw outcome;
    }

    return outcome;
  }
}
