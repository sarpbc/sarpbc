import { createError } from "#imports";
import { getApiErrorStatus } from "@sarpbc/utils";

interface EntityLoadErrorMessages {
  notFound: string;
  failed: string;
}

export const throwEntityLoadError: (cause: unknown, messages: EntityLoadErrorMessages) => never = (
  cause,
  messages,
) => {
  const status = cause === undefined || cause === null ? 404 : getApiErrorStatus(cause);
  const notFound = status === 404;
  throw createError({
    fatal: true,
    message: notFound ? messages.notFound : messages.failed,
    status: notFound ? 404 : (status ?? 500),
  });
};
