import { HealthIndicatorService } from "@nestjs/terminus";
import { setTimeout as delay } from "node:timers/promises";

const PING_TIMEOUT_MS = 1000;

/** Checks a dependency within a second; `ping` resolves to a failure message, or null when it is up. */
export const pingCheck = async (
  indicators: HealthIndicatorService,
  key: string,
  timeoutMessage: string,
  ping: () => Promise<string | null>,
) => {
  const indicator = indicators.check(key);
  const cancelTimer = new AbortController();

  const timeout = delay(PING_TIMEOUT_MS, undefined, { signal: cancelTimer.signal }).then(() => {
    throw new Error(timeoutMessage);
  });

  try {
    const failure = await Promise.race([ping(), timeout]);

    return failure === null ? indicator.up() : indicator.down({ message: failure });
  } catch (error) {
    return indicator.down({ message: error instanceof Error ? error.message : String(error) });
  } finally {
    cancelTimer.abort();
  }
};
