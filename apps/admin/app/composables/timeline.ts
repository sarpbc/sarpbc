import type { StaffTimelineEntry, TimelineEntryInput } from "@sarpbc/types";

export const getTimelineEntries = async () =>
  await unwrap(apiFetch<{ entries: StaffTimelineEntry[] }>("/timeline-entries"), "entries");

export const createTimelineEntry = async (input: TimelineEntryInput) =>
  await unwrap(
    apiFetch<{ entry: StaffTimelineEntry }>("/timeline-entries", {
      body: input,
      method: "POST",
    }),
    "entry",
  );

export const updateTimelineEntry = async (id: string, input: TimelineEntryInput) =>
  await unwrap(
    apiFetch<{ entry: StaffTimelineEntry }>(`/timeline-entries/${id}`, {
      body: input,
      method: "PATCH",
    }),
    "entry",
  );

export const deleteTimelineEntry = async (id: string) => {
  await apiFetch(`/timeline-entries/${id}`, { method: "DELETE" });
};
