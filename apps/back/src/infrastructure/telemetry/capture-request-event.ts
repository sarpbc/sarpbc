import type { PostHogProperties, PostHogService } from "./posthog.service";

const singleHeader = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value.at(0) : value;

export const captureRequestEvent = async (
  posthog: PostHogService,
  headers: Record<string, string | string[] | undefined>,
  event: string,
  properties?: PostHogProperties,
) => {
  posthog.capture({
    distinctId: singleHeader(headers["x-posthog-distinct-id"]),
    event,
    properties,
    sessionId: singleHeader(headers["x-posthog-session-id"]),
  });
  await posthog.flush();
};
