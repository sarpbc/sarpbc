import { describe, expect, it, vi } from "vitest";
import { Player } from "../../../roster/domain/player";
import { textOf } from "../../../../test/mcp-result";
import { statsTools } from "./stats-tools";
import type { PlayerComparisonService } from "../../../career/application/player-comparison.service";
import type { PlayerCareerStatsService } from "../../../match-stats/application/player-career-stats.service";
import type { CachedOverallPlayerStatsRead } from "../../../match-stats/infrastructure/cache/cached-overall-player-stats.read";
import type { OnThisDayService } from "../../../on-this-day/application/on-this-day.service";
import type { RecordBookService } from "../../../records/application/record-book.service";
import type { PlayerService } from "../../../roster/application/player.service";

const user = { email: "staff@test.com", id: "u1", role: "journalist" } as const;

const setup = () => {
  const player = Object.assign(new Player(), { id: "p1", name: "Zen", slug: "zen-rl" });
  const careerFilters: Parameters<PlayerCareerStatsService["forPlayer"]>[] = [];
  const overallCalls: Parameters<CachedOverallPlayerStatsRead["overall"]>[] = [];
  const days: Parameters<OnThisDayService["forDay"]>[0][] = [];

  const tools = statsTools({
    onThisDayService: {
      forDay: async (day) => {
        days.push(day);

        return await Promise.reject(new Error("unused"));
      },
    },
    overallPlayerStats: {
      overall: async (...args) => {
        overallCalls.push(args);

        return await Promise.reject(new Error("unused"));
      },
    },
    playerCareerStatsService: {
      forPlayer: async (...args) => {
        careerFilters.push(args);

        return await Promise.reject(new Error("unused"));
      },
    },
    playerComparisonService: { compare: vi.fn<PlayerComparisonService["compare"]>() },
    playerService: {
      findById: async () => null,
      findBySlug: async (slug) => (slug === player.slug ? player : null),
    } satisfies Pick<PlayerService, "findById" | "findBySlug">,
    recordBookService: { book: vi.fn<RecordBookService["book"]>() },
  });

  const call = async (name: string, args = {}) => {
    const tool = tools.find((candidate) => candidate.name === name);

    if (!tool) {
      throw new Error(`${name} is not defined`);
    }

    return await tool.run(user, args);
  };

  return { call, careerFilters, days, overallCalls };
};

const everyGame = {
  format: null,
  opponent: null,
  period: "all",
  since: null,
  team: null,
  until: null,
  venue: null,
};

describe("MCP stats tools", () => {
  it("reads a player's career stats with the default filter", async () => {
    const { call, careerFilters } = setup();

    await call("get_player_stats", { idOrSlug: "zen-rl" });

    expect(careerFilters).toStrictEqual([["p1", everyGame]]);
  });

  it("names the player it could not find", async () => {
    const { call } = setup();

    const result = await call("get_player_stats", { idOrSlug: "nobody" });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("nobody");
  });

  it("ranks players over ten games by default", async () => {
    const { call, overallCalls } = setup();

    await call("get_stats_leaderboard");

    expect(overallCalls).toStrictEqual([[everyGame, { count: 10, per: "player" }]]);
  });

  it("splits players by team on request, filters teams and coerces a calendar year", async () => {
    const { call, overallCalls } = setup();

    await call("get_stats_leaderboard", {
      by: "team",
      minGames: 5,
      opponent: "vitality",
      period: 2025,
      venue: "lan",
    });

    expect(overallCalls).toStrictEqual([
      [
        { ...everyGame, opponent: "vitality", period: 2025, venue: "lan" },
        { count: 5, per: "team" },
      ],
    ]);
  });

  it("reads today without a date and refuses a day that does not exist", async () => {
    const { call, days } = setup();

    await call("get_on_this_day");
    const invalid = await call("get_on_this_day", { date: "2025-02-30" });

    expect(days).toStrictEqual([null]);
    expect(invalid.isError).toBe(true);
  });
});
