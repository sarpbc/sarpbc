import type { NuxtApp } from "#app";

const SHARED_DATA_MAX_AGE_MS = 60_000;

const fetchedAt = new Map<string, number>();

/**
 * Whether `getCachedData` may reuse data several components share, such as the side rails: mounting
 * it again within a minute reuses what is loaded, while hydration reads the payload and refreshes
 * still fetch.
 */
export const canReuseSharedData = (
  key: string,
  nuxtApp: NuxtApp,
  cause: "initial" | "refresh:hook" | "refresh:manual" | "watch",
) => {
  if (import.meta.server) {
    return false;
  }

  if (nuxtApp.isHydrating === true) {
    return true;
  }

  const at = fetchedAt.get(key);
  const fresh = at !== undefined && Date.now() - at < SHARED_DATA_MAX_AGE_MS;

  if ((cause === "initial" || cause === "watch") && fresh && key in nuxtApp.payload.data) {
    return true;
  }

  fetchedAt.set(key, Date.now());

  return false;
};

/**
 * `getCachedData` for the side rails: reuses shared data as `canReuseSharedData` allows, and
 * fetches in the browser when the server rendered without it (`null`).
 */
export const getSharedCachedData = <T>(
  key: string,
  nuxtApp: NuxtApp,
  { cause }: { cause: "initial" | "refresh:hook" | "refresh:manual" | "watch" },
) =>
  canReuseSharedData(key, nuxtApp, cause)
    ? (useNuxtData<T | null>(key).data.value ?? undefined)
    : undefined;
