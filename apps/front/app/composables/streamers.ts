import type { LiveStreamer } from "@sarpbc/types";

const getLiveStreamers = async () => {
  const res = await apiFetch<{ streamers?: LiveStreamer[] }>("/streamers/live", {
    method: "GET",
  });

  return res.streamers ?? [];
};

/** Live tracked channels, most watched first. Client-only: the list changes every minute. */
export const useLiveStreamers = () => {
  const { data, error, pending, refresh } = useLazyAsyncData(
    "live-streamers",
    async () => await getLiveStreamers(),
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
