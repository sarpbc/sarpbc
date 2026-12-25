import { describe, expect, it } from "vitest";
import type { StatsFilter, TournamentPlayerStatsResponse } from "@sarpbc/types";
import type { StatsMinGames } from "../../domain/player-stats";
import { memoryRedis } from "../../../tournament/infrastructure/cache/memory-redis.test-utils";
import { CachedOverallPlayerStatsRead } from "./cached-overall-player-stats.read";

const stats: TournamentPlayerStatsResponse = {
  games: 12,
  players: [
    {
      games: 12,
      goalParticipation: 50,
      perGame: { assists: 0.5, demolitions: 1, goals: 1, saves: 2, shots: 3 },
      player: { currentTeam: null, id: "zen", name: "zen", nationality: null, slug: "zen" },
      rating: 1.02,
      shootingPercentage: 33.3,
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
      totals: { assists: 6, demolitions: 12, goals: 12, saves: 24, shots: 36 },
    },
  ],
  unlinkedAccounts: 1,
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

const BY_PLAYER: StatsMinGames = { count: 10, per: "player" };
const BY_TEAM: StatsMinGames = { count: 10, per: "team" };

const NOON = Date.UTC(2026, 0, 1, 12);

const ALL_KEY = 'player-stats:overall:["all",null,null,null,null,null,null,"player",10]';

const countingStats = (results: (() => Promise<TournamentPlayerStatsResponse>)[] = []) => {
  const requests: [StatsFilter, StatsMinGames][] = [];

  const source = {
    calls: 0,
    overall: async (filter: StatsFilter, minGames: StatsMinGames) => {
      source.calls += 1;
      source.requests.push([filter, minGames]);

      return await (results.shift() ?? (async () => stats))();
    },
    requests,
  };

  return source;
};

describe(CachedOverallPlayerStatsRead, () => {
  it("computes the leaderboard once for concurrent requests and serves it from Redis after", async () => {
    const source = countingStats();
    const redis = memoryRedis();
    const read = new CachedOverallPlayerStatsRead(source, redis, () => NOON);

    await Promise.all(Array.from({ length: 50 }, async () => await read.overall(ALL, BY_PLAYER)));
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);

    expect(source.calls).toBe(1);
    expect(redis.writes).toStrictEqual([
      { key: ALL_KEY, ttl: 600, value: JSON.stringify({ computedAt: NOON, stats }) },
    ]);
  });

  it("serves a leaderboard past its freshness once more while it recomputes it", async () => {
    const newer = { ...stats, games: 13 };
    const source = countingStats([async () => stats, async () => newer]);
    const clock = { now: NOON };
    const read = new CachedOverallPlayerStatsRead(source, memoryRedis(), () => clock.now);

    await read.overall(ALL, BY_PLAYER);
    clock.now += 59_000;
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
    expect(source.calls).toBe(1);

    clock.now += 1000;
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
    await expect.poll(() => source.calls).toBe(2);
    await expect.poll(async () => await read.overall(ALL, BY_PLAYER)).toStrictEqual(newer);
    expect(source.calls).toBe(2);
  });

  it("recomputes a stale leaderboard once however many requests find it stale", async () => {
    const recomputed = Promise.withResolvers<TournamentPlayerStatsResponse>();
    const source = countingStats([async () => stats, async () => await recomputed.promise]);
    const clock = { now: NOON };
    const read = new CachedOverallPlayerStatsRead(source, memoryRedis(), () => clock.now);

    await read.overall(ALL, BY_PLAYER);
    clock.now += 120_000;
    await read.overall(ALL, BY_PLAYER);
    await read.overall(ALL, BY_PLAYER);
    recomputed.resolve(stats);

    await expect.poll(() => source.calls).toBe(2);
  });

  it("keeps serving the kept leaderboard when recomputing it fails", async () => {
    const source = countingStats([
      async () => stats,
      async () => await Promise.reject(new Error("db down")),
    ]);

    const clock = { now: NOON };
    const read = new CachedOverallPlayerStatsRead(source, memoryRedis(), () => clock.now);

    await read.overall(ALL, BY_PLAYER);
    clock.now += 120_000;

    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
    await expect.poll(() => source.calls).toBe(2);
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
  });

  it("caches each filter, grouping and minimum under its own key", async () => {
    const source = countingStats();
    const redis = memoryRedis();
    const read = new CachedOverallPlayerStatsRead(source, redis);

    const filters: StatsFilter[] = [
      { ...ALL, period: 2024 },
      { ...ALL, period: "last-3-months" },
      { ...ALL, format: "1v1" },
      { ...ALL, venue: "lan" },
      { ...ALL, since: "2025-01-01" },
      { ...ALL, until: "2025-01-01" },
      { ...ALL, team: "vitality" },
      { ...ALL, opponent: "vitality" },
      ALL,
    ];

    await Promise.all([
      ...filters.map(async (filter) => await read.overall(filter, BY_PLAYER)),
      read.overall(ALL, BY_TEAM),
      read.overall(ALL, { count: 50, per: "player" }),
    ]);

    expect(source.requests).toStrictEqual([
      ...filters.map((filter) => [filter, BY_PLAYER]),
      [ALL, BY_TEAM],
      [ALL, { count: 50, per: "player" }],
    ]);
    expect(new Set(redis.writes.map(({ key }) => key)).size).toBe(filters.length + 2);
  });

  it("falls back to the database when Redis fails", async () => {
    const source = countingStats();
    const redis = memoryRedis();

    redis.failReads(new Error("down"));
    redis.failWrites(new Error("down"));

    const read = new CachedOverallPlayerStatsRead(source, redis);

    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
    expect(source.calls).toBe(2);
  });

  it("recomputes when the cached value no longer matches the response shape", async () => {
    const source = countingStats();
    const redis = memoryRedis();

    redis.entries.set(ALL_KEY, JSON.stringify({ players: "stale" }));

    await expect(
      new CachedOverallPlayerStatsRead(source, redis).overall(ALL, BY_PLAYER),
    ).resolves.toStrictEqual(stats);
    expect(source.calls).toBe(1);
  });

  it("lets the next request retry after a failed computation", async () => {
    const source = countingStats([async () => await Promise.reject(new Error("db down"))]);
    const read = new CachedOverallPlayerStatsRead(source, memoryRedis());

    await expect(read.overall(ALL, BY_PLAYER)).rejects.toThrow("db down");
    await expect(read.overall(ALL, BY_PLAYER)).resolves.toStrictEqual(stats);
  });
});
