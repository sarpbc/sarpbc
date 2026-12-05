import { useDocumentVisibility, useIntervalFn } from "@vueuse/core";

const LIVE_MATCH_REFRESH_INTERVAL_MS = 20_000;

export const useLiveMatchRefresh = function useLiveMatchRefresh(
  key: MaybeRefOrGetter<string>,
  hasLive: () => boolean,
) {
  if (import.meta.server) {
    return;
  }

  const visibility = useDocumentVisibility();

  const refresh = async () => {
    try {
      await refreshNuxtData(toValue(key));
    } catch (error) {
      console.error("Error refreshing live match:", error);
    }
  };

  const poll = useIntervalFn(
    () => {
      void refresh();
    },
    LIVE_MATCH_REFRESH_INTERVAL_MS,
    {
      immediate: false,
    },
  );

  let stopWatch: (() => void) | null = null;
  let disposed = false;

  onNuxtReady(() => {
    if (disposed) {
      return;
    }

    stopWatch = watch(
      () => hasLive() && visibility.value === "visible",
      (polling) => {
        poll.pause();

        if (!polling) {
          return;
        }

        void refreshNuxtData(toValue(key));
        poll.resume();
      },
      { immediate: true },
    );
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      stopWatch?.();
    });
  }
};
