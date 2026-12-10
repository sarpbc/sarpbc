import { normalizeName } from "./names";

/** Long enough for a worker to wait out Ballchasing rate limits on one file download. */
export const ANALYSIS_LEASE_MS = 60 * 60 * 1000;

export const MAX_ANALYSIS_ATTEMPTS = 5;

const FIRST_RETRY_MS = 5 * 60 * 1000;
const MAX_RETRY_MS = 6 * 60 * 60 * 1000;

export const replayFileKey = (ballchasingId: string) => `replays/${ballchasingId}.replay`;

export type AnalysisFailureOutcome = { status: "queued"; availableAt: Date } | { status: "failed" };

/** A retryable failure waits longer after each attempt; the last attempt or a permanent failure is final. */
export const afterFailure = (attempts: number, retryable: boolean, now: Date) => {
  if (!retryable || attempts >= MAX_ANALYSIS_ATTEMPTS) {
    return { status: "failed" } satisfies AnalysisFailureOutcome;
  }

  const delay = Math.min(FIRST_RETRY_MS * 2 ** Math.max(attempts - 1, 0), MAX_RETRY_MS);

  return {
    availableAt: new Date(now.getTime() + delay),
    status: "queued",
  } satisfies AnalysisFailureOutcome;
};

export interface AnalysedIdentity {
  name: string;
  platformId: string | null;
}

export interface StoredIdentity extends AnalysedIdentity {
  id: string;
}

/**
 * Pairs each stored player row of a replay with the parsed player it describes: by platform id, then
 * by exact name, then by normalized name. A parsed player pairs with one row at most.
 */
export const pairAnalysedPlayers = <T extends AnalysedIdentity>(
  rows: readonly StoredIdentity[],
  parsed: readonly T[],
) => {
  const pairs = new Map<string, T>();
  const free = new Set(parsed);

  const pass = (same: (row: StoredIdentity, player: T) => boolean) => {
    for (const row of rows) {
      if (pairs.has(row.id)) {
        continue;
      }

      const candidates = [...free].filter((player) => same(row, player));

      if (candidates.length === 1) {
        pairs.set(row.id, candidates[0]);
        free.delete(candidates[0]);
      }
    }
  };

  pass((row, player) => row.platformId !== null && row.platformId === player.platformId);
  pass((row, player) => row.name === player.name);
  pass((row, player) => normalizeName(row.name) === normalizeName(player.name));

  return pairs;
};
