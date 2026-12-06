import { isNonEmptyString } from "@sarpbc/utils";
import type { MatchListItem } from "@sarpbc/types";

export const MATCH_LIST_PAGE_SIZE = 20;

export const parseRouteOffset = (value: string | null | (string | null)[] | undefined) => {
  const parsed = Math.trunc(Number(Array.isArray(value) ? value[0] : value));

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

export const offsetPageQuery = (offset: number) => (offset > 0 ? { offset: String(offset) } : {});

const beginTime = (match: MatchListItem) =>
  isNonEmptyString(match.beginAt) ? new Date(match.beginAt).getTime() : 0;

const loadPage = async (kind: "schedule" | "results", offset: number) => {
  const query = { limit: MATCH_LIST_PAGE_SIZE, offset };

  switch (kind) {
    case "schedule": {
      const { live, upcoming, total } = await getUpcomingMatches(query);
      const byId = new Map([...live, ...upcoming].map((match) => [match.id, match]));

      return {
        liveMatchIds: live.map((match) => match.id),
        matches: [...byId.values()].toSorted((a, b) => beginTime(a) - beginTime(b)),
        total,
      };
    }

    case "results": {
      const { results, total } = await getMatchesResults(query);

      return { liveMatchIds: null, matches: results, total };
    }

    default: {
      const exhaustive: never = kind;

      return exhaustive;
    }
  }
};

/** The schedule or results page at the route's `offset`. */
export const useMatchListPage = (kind: "schedule" | "results") => {
  const route = useRoute();
  const offset = computed(() => parseRouteOffset(route.query.offset));

  const { data, pending, error, refresh } = useLazyAsyncData(
    () => `matches-${kind}-${offset.value}`,
    async () => await loadPage(kind, offset.value),
    { default: () => null, watch: [offset] },
  );

  return { data, error, offset, pending, refresh };
};
