import { describe, expect, it } from "vitest";
import type { PlayerCareerStats, StatsFilter } from "@sarpbc/types";
import { memoryRedis } from "../../../tournament/infrastructure/cache/memory-redis.test-utils";
import { CachedPlayerCareerStatsRead } from "./cached-player-career-stats.read";

const line = {
  games: 12,
  goalParticipation: 50,
  perGame: { assists: 0.5, demolitions: 1, goals: 1, saves: 2, shots: 3 },
  rating: 1.02,
  shootingPercentage: 33.3,
  totals: { assists: 6, demolitions: 12, goals: 12, saves: 24, shots: 36 },
};

const stats: PlayerCareerStats = {
  career: line,
  events: [
    {
      ...line,
      event: { id: "event-1", name: "RLCS Major", slug: "rlcs-major" },
      lastPlayedAt: "2025-12-14T18:00:00.000Z",
      teams: [
        {
          darkModeImageUrl: null,
          id: "team-vit",
          imageUrl: null,
          logoDarkUrl: null,
          logoLightUrl: null,
          name: "Vitality",
          slug: "vitality",
        },
      ],
    },
  ],
};

const ALL: StatsFilter = {
  format: null,
  opponent: null,
  period: "all",
  since: null,
  team: null,
  until: null,
  venue: null,
};

const setup = () => {
  const redis = memoryRedis();
  const content = { version: "v1" };
  const requests: [string, StatsFilter][] = [];

  const read = new CachedPlayerCareerStatsRead(
    {
      forPlayer: async (playerId, filter) => {
        requests.push([playerId, filter]);

        return stats;
      },
    },
    redis,
    async () => content.version,
    () => new Date(Date.UTC(2026, 0, 1, 12)),
  );

  return { content, read, redis, requests };
};

describe(CachedPlayerCareerStatsRead, () => {
  it("computes a player's stats once and serves them from Redis after", async () => {
    const { read, redis, requests } = setup();

    await expect(read.forPlayer("zen", ALL)).resolves.toStrictEqual(stats);
    await expect(read.forPlayer("zen", ALL)).resolves.toStrictEqual(stats);

    expect(requests).toStrictEqual([["zen", ALL]]);
    expect(redis.writes).toStrictEqual([
      {
        key: 'player-stats:career:v1:["2026-01-01","zen","all",null,null,null,null,null,null]',
        ttl: 86_400,
        value: JSON.stringify(stats),
      },
    ]);
  });

  it("keeps players and filters apart", async () => {
    const { read, requests } = setup();
    const recent: StatsFilter = { ...ALL, period: "last-3-months" };

    await read.forPlayer("zen", ALL);
    await read.forPlayer("vatira", ALL);
    await read.forPlayer("zen", recent);

    expect(requests).toStrictEqual([
      ["zen", ALL],
      ["vatira", ALL],
      ["zen", recent],
    ]);
  });

  it("recomputes once the content changes", async () => {
    const { content, read, requests } = setup();

    await read.forPlayer("zen", ALL);
    content.version = "v2";
    await read.forPlayer("zen", ALL);

    expect(requests).toHaveLength(2);
  });
});
