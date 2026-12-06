import type { LiveStreamer } from "@sarpbc/types";

/** Live tracked channels, most watched first. Client-only: the list changes every minute. */
export const useLiveStreamers = () => {
  const { data, error, pending, refresh } = useLazyAsyncData(
    "live-streamers",
    async () => {
      const { streamers } = await apiFetch<{ streamers: LiveStreamer[] }>("/streamers/live");

      return streamers;
    },
    {
      default: () => [],
      getCachedData: (key, nuxtApp, { cause }) =>
        canReuseSharedData(key, nuxtApp, cause)
          ? useNuxtData<LiveStreamer[]>(key).data.value
          : undefined,
      server: false,
    },
  );

  return { error, pending, refresh, streamers: data };
};
