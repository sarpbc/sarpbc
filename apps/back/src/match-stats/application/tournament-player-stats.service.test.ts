import type { StatsFilter } from "@sarpbc/types";
import { describe, expect, it } from "vitest";
import type { StatsScope } from "../domain/player-stats";
import { emptyRatingInputs } from "../domain/rating";
import { TournamentPlayerStatsService } from "./tournament-player-stats.service";

const scopes: StatsScope[] = [];

const everyGame: StatsFilter = {
  format: null,
  opponent: null,
  period: "all",
  since: null,
  team: null,
  until: null,
  venue: null,
};

const service = new TournamentPlayerStatsService(
  {
    playerStats: async (scope) => {
      scopes.push(scope);

      return {
        games: 2,
        tallies: [
          {
            games: 2,
            lastPlayedAt: null,
            player: { currentTeam: null, id: "zen", name: "zen", nationality: null, slug: "zen" },
            rating: emptyRatingInputs(),
            team: {
              darkModeImageUrl: null,
              id: "team-vit",
              imageUrl: null,
              logoDarkUrl: null,
              logoLightUrl: null,
              name: "Vitality",
              slug: "vitality",
            },
            teamGoals: 6,
            totals: { assists: 2, demolitions: 0, goals: 2, saves: 2, shots: 4 },
          },
        ],
        unlinkedAccounts: 0,
      };
    },
  },
  () => new Date("2026-06-07T00:00:00.000Z"),
);

describe(TournamentPlayerStatsService, () => {
  it("aggregates only the redistributable stages of an event", async () => {
    scopes.length = 0;

    const stats = await service.forStages([
      { id: "group-stage", source: "manual" },
      { id: "qualifier", source: "startgg" },
      { id: "finals", source: "pandascore" },
    ]);

    expect(scopes).toStrictEqual([{ ids: ["group-stage", "finals"], kind: "tournaments" }]);
    expect(stats).toMatchObject({ games: 2, players: [{ games: 2, totals: { goals: 2 } }] });
  });

  it("returns empty stats for a start.gg stage without querying", async () => {
    scopes.length = 0;

    await expect(
      service.forStages([{ id: "qualifier", source: "startgg" }]),
    ).resolves.toStrictEqual({ games: 0, players: [], unlinkedAccounts: 0 });
    expect(scopes).toStrictEqual([]);
  });

  it("aggregates every redistributable tournament into the overall leaderboard", async () => {
    scopes.length = 0;

    await expect(service.overall(everyGame, { count: 10, per: "player" })).resolves.toMatchObject({
      games: 2,
      players: [{ games: 2 }],
    });
    expect(scopes).toStrictEqual([
      {
        kind: "redistributable",
        minGames: { count: 10, per: "player" },
        selection: {
          format: null,
          opponentSlug: null,
          range: { from: null, to: null },
          teamSlug: null,
          venue: null,
        },
      },
    ]);
  });

  it("narrows the overall leaderboard to one period, format, venue, team and opponent", async () => {
    scopes.length = 0;

    await service.overall(
      {
        ...everyGame,
        format: "2v2",
        opponent: "vitality",
        period: "last-3-months",
        team: "karmine-corp",
        venue: "online",
      },
      { count: 3, per: "team" },
    );

    expect(scopes).toStrictEqual([
      {
        kind: "redistributable",
        minGames: { count: 3, per: "team" },
        selection: {
          format: "2v2",
          opponentSlug: "vitality",
          range: { from: new Date("2026-03-07T00:00:00.000Z"), to: null },
          teamSlug: "karmine-corp",
          venue: "online",
        },
      },
    ]);
  });
});
