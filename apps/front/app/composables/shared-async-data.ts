import type { NuxtApp } from "#app";

const SHARED_DATA_MAX_AGE_MS = 60_000;

const fetchedAt = new Map<string, number>();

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

export const getSharedCachedData = <T>(
  key: string,
  nuxtApp: NuxtApp,
  { cause }: { cause: "initial" | "refresh:hook" | "refresh:manual" | "watch" },
) =>
  canReuseSharedData(key, nuxtApp, cause)
    ? (useNuxtData<T | null>(key).data.value ?? undefined)
    : undefined;
