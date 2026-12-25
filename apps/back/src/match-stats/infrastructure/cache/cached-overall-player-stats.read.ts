import { log } from "evlog";
import { z } from "zod";
import type { StatsFilter, TournamentPlayerStatsResponse } from "@sarpbc/types";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { TournamentPlayerStatsService } from "../../application/tournament-player-stats.service";
import type { StatsMinGames } from "../../domain/player-stats";

const keyOf = (
  { period, since, until, format, venue, team, opponent }: StatsFilter,
  { count, per }: StatsMinGames,
) =>
  `player-stats:overall:${JSON.stringify([period, since, until, format, venue, team, opponent, per, count])}`;

const FRESH_SECONDS = 60;

// WARNING: a leaderboard past FRESH_SECONDS is served once more while it is recomputed, so this bounds how old a response can be.
const KEPT_SECONDS = 600;

const counts = z.object({
  assists: z.number(),
  demolitions: z.number(),
  goals: z.number(),
  saves: z.number(),
  shots: z.number(),
});

const logos = {
  darkModeImageUrl: z.string().nullable(),
  imageUrl: z.string().nullable(),
  logoDarkUrl: z.string().nullable(),
  logoLightUrl: z.string().nullable(),
};

const response = z.object({
  games: z.number(),
  players: z.array(
    z.object({
      games: z.number(),
      goalParticipation: z.number().nullable(),
      perGame: counts,
      player: z.object({
        currentTeam: z.object({ ...logos, name: z.string(), slug: z.string() }).nullable(),
        id: z.string(),
        name: z.string(),
        nationality: z.string().nullable(),
        slug: z.string(),
      }),
      rating: z.number().nullable(),
      shootingPercentage: z.number().nullable(),
      teams: z.array(
        z.object({
          ...logos,
          id: z.string().nullable(),
          name: z.string(),
          slug: z.string().nullable(),
        }),
      ),
      totals: counts,
    }),
  ),
  unlinkedAccounts: z.number(),
}) satisfies z.ZodType<TournamentPlayerStatsResponse>;

const kept = z.object({ computedAt: z.number(), stats: response });

const diagnose = (key: string, operation: string, error: Error) => {
  log.warn({
    component: "CachedOverallPlayerStatsRead",
    error,
    key,
    message: "Optional overall player stats cache failed",
    operation,
  });
};

export class CachedOverallPlayerStatsRead {
  private readonly pending = new Map<string, Promise<TournamentPlayerStatsResponse>>();

  private readonly refreshing = new Set<string>();

  constructor(
    private readonly stats: Pick<TournamentPlayerStatsService, "overall">,
    private readonly redis: Pick<RedisService, "get" | "set">,
    private readonly now: () => number = Date.now,
  ) {}

  async overall(filter: StatsFilter, minGames: StatsMinGames) {
    const key = keyOf(filter, minGames);
    let pending = this.pending.get(key);

    if (!pending) {
      pending = this.load(key, filter, minGames).finally(() => {
        this.pending.delete(key);
      });
      this.pending.set(key, pending);
    }

    return (await pending) satisfies TournamentPlayerStatsResponse;
  }

  private async load(key: string, filter: StatsFilter, minGames: StatsMinGames) {
    const cached = await this.readCached(key);

    if (!cached) {
      return (await this.compute(key, filter, minGames)) satisfies TournamentPlayerStatsResponse;
    }

    if (this.now() - cached.computedAt >= FRESH_SECONDS * 1000 && !this.refreshing.has(key)) {
      this.refreshing.add(key);
      void this.refresh(key, filter, minGames);
    }

    return cached.stats satisfies TournamentPlayerStatsResponse;
  }

  private async refresh(key: string, filter: StatsFilter, minGames: StatsMinGames) {
    try {
      await this.compute(key, filter, minGames);
    } catch (error) {
      diagnose(key, "refresh", error instanceof Error ? error : new Error(String(error)));
    } finally {
      this.refreshing.delete(key);
    }
  }

  private async compute(key: string, filter: StatsFilter, minGames: StatsMinGames) {
    const stats = await this.stats.overall(filter, minGames);

    try {
      await this.redis.set(
        key,
        JSON.stringify({ computedAt: this.now(), stats } satisfies z.infer<typeof kept>),
        KEPT_SECONDS,
      );
    } catch (error) {
      diagnose(key, "write", error instanceof Error ? error : new Error(String(error)));
    }

    return stats satisfies TournamentPlayerStatsResponse;
  }

  private async readCached(key: string) {
    try {
      const cached = await this.redis.get(key);

      if (cached === null) {
        return null;
      }

      const result = kept.safeParse(JSON.parse(cached));

      if (!result.success) {
        diagnose(key, "decode", result.error);

        return null;
      }

      return result.data;
    } catch (error) {
      diagnose(key, "read", error instanceof Error ? error : new Error(String(error)));

      return null;
    }
  }
}
