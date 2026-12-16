import { getApiErrorCode, getApiErrorStatus, isNonEmptyString } from "@sarpbc/utils";

interface ApiFailure<Reason extends string> {
  ok: false;
  reason: Reason | "unauthorized" | "unknown";
}

export const apiFailure = <Reason extends string>(
  cause: unknown,
  action: string,
  reasons: { codes?: Record<string, Reason>; statuses?: Record<number, Reason> } = {},
) => {
  const status = getApiErrorStatus(cause);
  const code = getApiErrorCode(cause);

  if (status === 401) {
    return { ok: false, reason: "unauthorized" } satisfies ApiFailure<Reason>;
  }

  const reason =
    (isNonEmptyString(code) ? reasons.codes?.[code] : undefined) ??
    (status === undefined ? undefined : reasons.statuses?.[status]);

  if (reason !== undefined) {
    return { ok: false, reason } satisfies ApiFailure<Reason>;
  }

  console.error(`Error ${action}:`, cause);

  return { ok: false, reason: "unknown" } satisfies ApiFailure<Reason>;
};

/** Resolves `request` to `null` when the API answers 404. */
export const nullOnNotFound = async <T>(request: Promise<T>) => {
  try {
    return await request;
  } catch (error) {
    if (getApiErrorStatus(error) === 404) {
      return null;
    }

    throw error;
  }
};
