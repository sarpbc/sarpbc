import { describe, expect, it } from "vitest";
import type { Ranking, RankingRegion } from "@sarpbc/types";
import { memoryRedis } from "../../../tournament/infrastructure/cache/memory-redis.test-utils";
import { CachedRankingRead } from "./cached-ranking.read";

const rankingOf = (points: number): Ranking => ({
  entries: [
    {
      players: [{ name: "zen", slug: "zen" }],
      points,
      rank: 1,
      results: [
        {
          event: { name: "RLCS Major Paris 2026", slug: "rlcs-major-paris-2026" },
          place: 1,
          points,
          teamName: "Vitality",
        },
      ],
      team: {
        darkModeImageUrl: null,
        imageUrl: null,
        logoDarkUrl: null,
        logoLightUrl: null,
        name: "Vitality",
        slug: "vitality",
      },
    },
  ],
});

const setup = () => {
  const regions: (RankingRegion | null)[] = [];

  const rankings = {
    ranking: async (_now: Date, region: RankingRegion | null) => {
      regions.push(region);

      return rankingOf(regions.length);
    },
  };

  return { cache: new CachedRankingRead(rankings, memoryRedis()), regions };
};

describe(CachedRankingRead, () => {
  it("computes the world ranking once", async () => {
    const { cache, regions } = setup();

    await cache.ranking(null);

    await expect(cache.ranking(null)).resolves.toStrictEqual(rankingOf(1));
    expect(regions).toStrictEqual([null]);
  });

  it("keeps each region apart", async () => {
    const { cache, regions } = setup();

    await cache.ranking(null);

    await expect(cache.ranking("eu")).resolves.toStrictEqual(rankingOf(2));
    expect(regions).toStrictEqual([null, "eu"]);
  });

  it("computes again after an invalidation", async () => {
    const { cache } = setup();

    await cache.ranking(null);
    await cache.invalidate();

    await expect(cache.ranking(null)).resolves.toStrictEqual(rankingOf(2));
  });
});
