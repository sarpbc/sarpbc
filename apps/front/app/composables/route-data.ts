const PREFETCH_TTL_MS = 30_000;

interface Prefetched<T> {
  at: number;
  promise: Promise<T>;
}

/**
 * A page's data request that can start ahead of navigation. `load` consumes a fresh prefetch once,
 * so the page opens on data already in flight while later refreshes always hit the API.
 */
export const defineRouteData = function defineRouteData<Args extends unknown[], T>(
  keyOf: (...args: Args) => string,
  fetch: (...args: Args) => Promise<T>,
) {
  const prefetched = new Map<string, Prefetched<T>>();

  const fresh = (key: string) => {
    const entry = prefetched.get(key);

    if (entry && performance.now() - entry.at < PREFETCH_TTL_MS) {
      return entry;
    }

    prefetched.delete(key);

    return null;
  };

  const settle = async (key: string, promise: Promise<T>) => {
    try {
      return await promise;
    } catch {
      prefetched.delete(key);

      return null;
    }
  };

  return {
    key: keyOf,
    async load(...args: Args) {
      if (import.meta.server) {
        return await fetch(...args);
      }

      const key = keyOf(...args);
      const entry = fresh(key);
      prefetched.delete(key);

      return await (entry?.promise ?? fetch(...args));
    },
    async prefetch(...args: Args) {
      const key = keyOf(...args);
      const entry = fresh(key);

      if (entry) {
        return await settle(key, entry.promise);
      }

      const now = performance.now();

      for (const [staleKey, stale] of prefetched) {
        if (now - stale.at >= PREFETCH_TTL_MS) {
          prefetched.delete(staleKey);
        }
      }

      const promise = fetch(...args);
      prefetched.set(key, { at: now, promise });

      return await settle(key, promise);
    },
  };
};

/** The news article page data, per content locale. */
export const newsArticleData = defineRouteData(
  (slug: string, locale: string) => `news-${slug}-${locale}`,
  async (slug: string, locale: string) => await getNewsArticle(slug, locale),
);

/** The match page data. */
export const matchDetailData = defineRouteData(
  (ref: string) => `match-${ref}`,
  async (ref: string) => await getMatchById(ref),
);

/** The event or stage page data, keyed by its path segments. */
export const tournamentPathData = defineRouteData(
  (segments: readonly string[]) => `tournament-path-${segments.join("/")}`,
  async (segments: readonly string[]) => await resolveTournamentPath(segments),
);

/** The stage Matches tab data. */
export const tournamentMatchesData = defineRouteData(
  (tournamentId: string) => `tournament-matches-${tournamentId}`,
  async (tournamentId: string) => await getTournamentMatches(tournamentId),
);
