import type { OnThisDay } from "@sarpbc/types";

export const useOnThisDay = () => {
  const { data, pending, error, refresh } = useLazyAsyncData(
    "on-this-day",
    async () => await apiFetch<OnThisDay>("/on-this-day"),
  );

  const events = computed(() => data.value?.events ?? []);
  const date = computed(() => data.value?.date ?? null);

  return { date, error, events, pending, refresh };
};
