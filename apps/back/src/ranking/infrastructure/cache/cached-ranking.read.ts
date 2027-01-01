import { z } from "zod";
import type { Ranking, RankingRegion } from "@sarpbc/types";
import { GenerationCache } from "../../../infrastructure/redis/generation-cache";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { RankingService } from "../../application/ranking.service";

const TTL_SECONDS = 60 * 60;

const nullableText = z.string().nullable();

const named = z.object({ name: z.string(), slug: z.string() });

const ranking = z.object({
  entries: z.array(
    z.object({
      players: z.array(named),
      points: z.number(),
      rank: z.number(),
      results: z.array(
        z.object({
          event: named,
          place: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(16)]),
          points: z.number(),
          teamName: z.string(),
        }),
      ),
      team: named.extend({
        darkModeImageUrl: nullableText,
        imageUrl: nullableText,
        logoDarkUrl: nullableText,
        logoLightUrl: nullableText,
      }),
    }),
  ),
}) satisfies z.ZodType<Ranking>;

export class CachedRankingRead {
  private readonly cache: GenerationCache<Ranking>;

  constructor(
    private readonly rankings: Pick<RankingService, "ranking">,
    redis: Pick<RedisService, "get" | "set">,
  ) {
    this.cache = new GenerationCache(redis, {
      name: "ranking",
      schema: ranking,
      ttlSeconds: TTL_SECONDS,
    });
  }

  async ranking(region: RankingRegion | null) {
    return await this.cache.read(
      region ?? "world",
      async () => await this.rankings.ranking(new Date(), region),
    );
  }

  async invalidate() {
    await this.cache.invalidate();
  }
}
