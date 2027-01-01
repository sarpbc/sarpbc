import { RANKING_REGIONS } from "@sarpbc/types";
import type { Ranking, RankingEntry, RankingRegion } from "@sarpbc/types";
import type { MaybeRefOrGetter } from "vue";

const getRanking = async (region: RankingRegion | null) => {
  const { entries } = await apiFetch<Ranking>("/ranking", {
    query: { region: region ?? undefined },
  });

  return entries;
};

const noEntries = (): RankingEntry[] => [];

export const parseRankingRegion = (value: string | undefined) =>
  RANKING_REGIONS.find((region) => region === value) ?? null;

export const useRanking = async ({
  lazy,
  region = null,
  limit = null,
}: {
  lazy: boolean;
  region?: MaybeRefOrGetter<RankingRegion | null>;
  limit?: number | null;
}) =>
  await useAsyncData(
    () => `ranking-${toValue(region) ?? "world"}-${limit ?? "all"}`,
    async () => {
      const entries = await getRanking(toValue(region));

      return limit === null ? entries : entries.slice(0, limit);
    },
    {
      default: noEntries,
      getCachedData: getSharedCachedData,
      lazy,
      watch: [() => toValue(region)],
    },
  );
