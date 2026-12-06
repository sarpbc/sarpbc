export const UPCOMING_MATCHES_KEY = "upcoming-matches";

export const useUpcomingMatches = async () =>
  await useLazyAsyncData(UPCOMING_MATCHES_KEY, async () => await getSidebarUpcomingMatches(), {
    getCachedData: getSharedCachedData,
  });
