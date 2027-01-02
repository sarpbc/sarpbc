import type { H3Event } from "h3";
import { CONTENT_VERSION_HEADER } from "@sarpbc/types";
import type { ContentVersion } from "@sarpbc/types";

const CHECK_INTERVAL_MS = 10_000;
const CHECK_TIMEOUT_MS = 2000;
const MINUTE_MS = 60_000;

let known: string | null = null;
let checkedAt = 0;
let pending: Promise<void> | null = null;

const check = async () => {
  const response = await serverApiFetch<ContentVersion>("/content-version", {
    timeout: CHECK_TIMEOUT_MS,
  }).catch(() => null);

  known = response?.version ?? known;
  checkedAt = Date.now();
  pending = null;
};

const contentVersion = async () => {
  if (Date.now() - checkedAt > CHECK_INTERVAL_MS) {
    pending ??= check();
    await pending;
  }

  return known ?? `minute-${Math.floor(Date.now() / MINUTE_MS)}`;
};

const versionedCache = (event: H3Event) => {
  const { cache } = getRouteRules(event);

  return cache !== undefined &&
    cache !== false &&
    cache.varies?.includes(CONTENT_VERSION_HEADER) === true
    ? cache
    : null;
};

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("request", async (event) => {
    if (versionedCache(event) !== null) {
      event.node.req.headers[CONTENT_VERSION_HEADER] = await contentVersion();
    }
  });

  nitroApp.hooks.hook("beforeResponse", (event) => {
    const cache = versionedCache(event);
    const sent = String(getResponseHeader(event, "cache-control"));

    if (cache !== null && sent.includes("stale-while-revalidate")) {
      setResponseHeader(event, "cache-control", `max-age=${cache.maxAge}`);
    }
  });
});
