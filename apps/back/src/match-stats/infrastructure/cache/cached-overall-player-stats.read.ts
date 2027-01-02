import { z } from "zod";
import type { StatsFilter, TournamentPlayerStatsResponse } from "@sarpbc/types";
import { isoDay } from "@sarpbc/utils";
import { GenerationCache } from "../../../infrastructure/redis/generation-cache";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { TournamentPlayerStatsService } from "../../application/tournament-player-stats.service";
import type { StatsMinGames } from "../../domain/player-stats";
import { statLine, statsTeam, teamLogos } from "./player-stats.schemas";

const TTL_SECONDS = 24 * 60 * 60;

const response = z.object({
  games: z.number(),
  players: z.array(
    z.object({
      ...statLine,
      player: z.object({
        currentTeam: z.object({ ...teamLogos, name: z.string(), slug: z.string() }).nullable(),
        id: z.string(),
        name: z.string(),
        nationality: z.string().nullable(),
        slug: z.string(),
      }),
      teams: z.array(statsTeam),
    }),
  ),
  unlinkedAccounts: z.number(),
}) satisfies z.ZodType<TournamentPlayerStatsResponse>;

export class CachedOverallPlayerStatsRead {
  private readonly cache: GenerationCache<TournamentPlayerStatsResponse>;

  constructor(
    private readonly stats: Pick<TournamentPlayerStatsService, "overall">,
    redis: Pick<RedisService, "get" | "set">,
    contentVersion: () => Promise<string>,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.cache = new GenerationCache(redis, {
      generation: contentVersion,
      name: "player-stats:overall",
      schema: response,
      ttlSeconds: TTL_SECONDS,
    });
  }

  async overall(filter: StatsFilter, minGames: StatsMinGames) {
    const { period, since, until, format, venue, team, opponent } = filter;

    return (await this.cache.read(
      JSON.stringify([
        isoDay(this.now()),
        period,
        since,
        until,
        format,
        venue,
        team,
        opponent,
        minGames.per,
        minGames.count,
      ]),
      async () => await this.stats.overall(filter, minGames),
    )) satisfies TournamentPlayerStatsResponse;
  }
}
