import type { TimelineEntry } from "@sarpbc/types";

export const getTimeline = async () => {
  const { entries } = await apiFetch<{ entries: TimelineEntry[] }>("/timeline");

  return entries;
};
