import { z } from "zod";
import type { PlayerCareerStats, StatsFilter } from "@sarpbc/types";
import { isoDay } from "@sarpbc/utils";
import { GenerationCache } from "../../../infrastructure/redis/generation-cache";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { PlayerCareerStatsService } from "../../application/player-career-stats.service";
import { statLine, statsTeam } from "./player-stats.schemas";

const TTL_SECONDS = 24 * 60 * 60;

const careerStats = z.object({
  career: z.object(statLine),
  events: z.array(
    z.object({
      ...statLine,
      event: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
      lastPlayedAt: z.string().nullable(),
      teams: z.array(statsTeam),
    }),
  ),
}) satisfies z.ZodType<PlayerCareerStats>;

export class CachedPlayerCareerStatsRead {
  private readonly cache: GenerationCache<PlayerCareerStats>;

  constructor(
    private readonly stats: Pick<PlayerCareerStatsService, "forPlayer">,
    redis: Pick<RedisService, "get" | "set">,
    contentVersion: () => Promise<string>,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.cache = new GenerationCache(redis, {
      generation: contentVersion,
      name: "player-stats:career",
      schema: careerStats,
      ttlSeconds: TTL_SECONDS,
    });
  }

  async forPlayer(playerId: string, filter: StatsFilter) {
    const { period, since, until, format, venue, team, opponent } = filter;

    return (await this.cache.read(
      JSON.stringify([
        isoDay(this.now()),
        playerId,
        period,
        since,
        until,
        format,
        venue,
        team,
        opponent,
      ]),
      async () => await this.stats.forPlayer(playerId, filter),
    )) satisfies PlayerCareerStats;
  }
}
