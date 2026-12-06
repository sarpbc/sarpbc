import type { SeasonArchive, SeasonArchiveSummary } from "@sarpbc/types";

export const getSeasonArchives = async () => {
  const { seasons } = await apiFetch<{ seasons: SeasonArchiveSummary[] }>("/season-archives");

  return seasons;
};

export const getSeasonArchive = async (slug: string) =>
  await nullOnNotFound(apiFetch<SeasonArchive>(`/season-archives/${encodeURIComponent(slug)}`));
