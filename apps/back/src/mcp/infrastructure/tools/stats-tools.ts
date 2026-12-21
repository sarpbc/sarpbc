import { parseIsoDay } from "@sarpbc/utils";
import { z } from "zod";
import type { PlayerComparisonService } from "../../../career/application/player-comparison.service";
import { ComparePlayersQueryDto } from "../../../career/infrastructure/http/dto/compare-players-query.dto";
import { mapComparison } from "../../../career/infrastructure/http/player-comparison.mapper";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import type { PlayerCareerStatsService } from "../../../match-stats/application/player-career-stats.service";
import type { CachedOverallPlayerStatsRead } from "../../../match-stats/infrastructure/cache/cached-overall-player-stats.read";
import { PlayerStatsQueryDto } from "../../../match-stats/infrastructure/http/dto/player-stats-query.dto";
import { StatsFilterDto } from "../../../match-stats/infrastructure/http/dto/stats-filter.dto";
import type { OnThisDayService } from "../../../on-this-day/application/on-this-day.service";
import type { RecordBookService } from "../../../records/application/record-book.service";
import { RecordBookQueryDto } from "../../../records/infrastructure/http/dto/record-book.dto";
import type { PlayerService } from "../../../roster/application/player.service";
import { defineTool } from "../define-tool";
import { requireByIdOrSlug } from "./find-by-id-or-slug";
import { describeFields, idOrSlugField } from "./tool-input";

export interface StatsToolServices {
  playerService: Pick<PlayerService, "findById" | "findBySlug">;
  playerCareerStatsService: Pick<PlayerCareerStatsService, "forPlayer">;
  overallPlayerStats: Pick<CachedOverallPlayerStatsRead, "overall">;
  recordBookService: Pick<RecordBookService, "book">;
  playerComparisonService: Pick<PlayerComparisonService, "compare">;
  onThisDayService: Pick<OnThisDayService, "forDay">;
}

const STATS_SCOPE =
  "Counts goals, assists, saves, shots and demolitions from the Ballchasing games imported for redistributable matches (start.gg left out).";

const STATS_FILTER_FIELDS = {
  format: "Team size to count: 1v1, 2v2 or 3v3. Omit for every format.",
  opponent: "Slug of the team played against. Omit for every opponent.",
  period: "all (default), last-3-months, or a calendar year such as 2025.",
  since: "First day to count (YYYY-MM-DD). With since or until, period is ignored.",
  team: "Slug of the team the player played for. Omit for every team.",
  until: "Last day to count (YYYY-MM-DD).",
  venue: "lan or online. Omit for both.",
};

export const statsTools = ({
  playerService,
  playerCareerStatsService,
  overallPlayerStats,
  recordBookService,
  playerComparisonService,
  onThisDayService,
}: StatsToolServices) => [
  defineTool({
    description: `Get a player's career game stats: totals, per-game averages, shooting percentage and goal participation, overall and per event and team. ${STATS_SCOPE}`,
    handler: async ({ idOrSlug, ...filter }) => {
      const player = await requireByIdOrSlug(playerService, idOrSlug, "Player");

      return {
        player: { id: player.id, name: player.name, slug: player.slug },
        stats: await playerCareerStatsService.forPlayer(player.id, filter),
      };
    },
    input: {
      idOrSlug: idOrSlugField("Player", "zen-rl"),
      ...describeFields(StatsFilterDto.shape, STATS_FILTER_FIELDS),
    },
    name: "get_player_stats",
  }),

  defineTool({
    description: `Get the stats leaderboard of the public /stats/players page: every player with enough games, with totals, per-game averages, shooting percentage and goal participation. ${STATS_SCOPE}`,
    handler: async ({ by, minGames, ...filter }) =>
      await overallPlayerStats.overall(filter, { count: minGames, per: by }),
    input: describeFields(PlayerStatsQueryDto.shape, {
      ...STATS_FILTER_FIELDS,
      by: "player (default) for one row per player, or team for one row per player and team.",
      minGames: "Fewest games a row needs. Defaults to 10.",
    }),
    name: "get_stats_leaderboard",
  }),

  defineTool({
    description:
      "Get the record book of the public /records page: most titles, win streaks, youngest champions and the other all-time records, start.gg left out.",
    handler: async ({ venue }) => await recordBookService.book(venue ?? null),
    input: describeFields(RecordBookQueryDto.shape, {
      venue: "lan or online to count only those events. Omit for both.",
    }),
    name: "get_records",
  }),

  defineTool({
    description:
      "Compare two players' careers: teams, titles, series record, earnings and awards, plus their head-to-head series on opposite sides. start.gg tournaments and matches are left out.",
    handler: async ({ a, b, era }) =>
      mapComparison(await playerComparisonService.compare(a, b, era ?? null)),
    input: describeFields(ComparePlayersQueryDto.shape, {
      a: "First player's slug.",
      b: "Second player's slug.",
      era: "open or pre-open to restrict both careers to that era. Omit for the whole career.",
    }),
    name: "compare_players",
  }),

  defineTool({
    description:
      "Get what happened in Rocket League esports on a calendar day in past years: titles, finals, transfers and staff-written facts, as on the public home page.",
    handler: async ({ date }) => {
      if (date === undefined) {
        return await onThisDayService.forDay(null);
      }

      const day = parseIsoDay(date);

      if (!day) {
        throw new InvalidInputError("The date is not a calendar date.");
      }

      return await onThisDayService.forDay(day);
    },
    input: {
      date: z.iso
        .date()
        .optional()
        .describe("Day to read (YYYY-MM-DD). Defaults to today in Paris."),
    },
    name: "get_on_this_day",
  }),
];
