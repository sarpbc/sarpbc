const PREFETCH_TTL_MS = 30_000;

interface Prefetched<T> {
  at: number;
  promise: Promise<T>;
}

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

export const newsArticleData = defineRouteData(
  (slug: string, locale: string) => `news-${slug}-${locale}`,
  getNewsArticle,
);

export const matchDetailData = defineRouteData((ref: string) => `match-${ref}`, getMatchById);

export const tournamentPathData = defineRouteData(
  (segments: readonly string[]) => `tournament-path-${segments.join("/")}`,
  resolveTournamentPath,
);

export const tournamentMatchesData = defineRouteData(
  (tournamentId: string) => `tournament-matches-${tournamentId}`,
  getTournamentMatches,
);
