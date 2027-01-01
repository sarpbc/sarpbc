import type { RankingRegion, RankingSettings } from "@sarpbc/types";
import { describe, expect, it } from "vitest";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { ActiveContract, EventPlayer, RankingSources, RankingWeights } from "./ports";
import { RankingWeightsService } from "./ranking-weights.service";
import { RankingService } from "./ranking.service";

const NOW = new Date("2026-12-15T12:00:00Z");
const MAJOR = "major";

const settings: RankingSettings = {
  expiryMonths: 12,
  firstShare: 100,
  fullMonths: 3,
  partialRosterShare: 67,
  secondShare: 70,
  topEightShare: 25,
  topFourShare: 45,
  topSixteenShare: 10,
};

const event = (id: string, endAt: string, categoryId: string | null = MAJOR) => ({
  categoryId,
  endAt: new Date(endAt),
  id,
  name: id.toUpperCase(),
  slug: id,
});

const final = (eventId: string, winnerTeamId: string, loserTeamId: string) => ({
  at: new Date("2026-12-01T18:00:00Z"),
  eventId,
  teamIds: [winnerTeamId, loserTeamId],
  winnerTeamId,
});

const roster = (eventId: string, teamId: string, ...playerIds: string[]) =>
  playerIds.map((playerId) => ({ eventId, playerId, teamId }) satisfies EventPlayer);

const contracts = (teamId: string, startDate: string, ...playerIds: string[]) =>
  playerIds.map(
    (playerId) =>
      ({
        endDate: null,
        playerId,
        startDate: new Date(startDate),
        teamId,
      }) satisfies ActiveContract,
  );

const named = (ids: string[]) => ids.map((id) => ({ id, name: id.toUpperCase(), slug: id }));

const sourcesOf = (overrides: Partial<RankingSources>) =>
  ({
    activeContracts: async () => [],
    events: async () => [event("kick-off", "2026-12-01T20:00:00Z")],
    latestLeagues: async () => [],
    lineups: async () => [],
    players: async (ids) => named(ids),
    series: async () => [final("kick-off", "falcons", "vitality")],
    stageRosters: async () => [],
    teams: async (ids) =>
      named(ids).map((team) => ({
        ...team,
        darkModeImageUrl: null,
        imageUrl: null,
        logoDarkUrl: null,
        logoLightUrl: null,
      })),
    ...overrides,
  }) satisfies RankingSources;

const weights = {
  categories: async () => [{ id: MAJOR, name: "Major", points: 700 }],
  category: async (id) => (id === MAJOR ? { id, name: "Major", points: 700 } : null),
  classify: async () => {},
  eventExists: async (id) => id === "kick-off",
  removeCategory: async (id) => id === MAJOR,
  saveCategory: async () => {},
  saveSettings: async () => {},
  settings: async () => settings,
} satisfies RankingWeights;

const standings = async (overrides: Partial<RankingSources>) => {
  const { entries } = await new RankingService(sourcesOf(overrides), weights).ranking(NOW);

  return entries.map(({ rank, team, points }) => [rank, team.slug, points]);
};

describe(RankingService, () => {
  it("moves a result to the players' new team and cuts it when one of them left", async () => {
    await expect(
      standings({
        activeContracts: async () => [
          ...contracts("new-home", "2026-12-05", "a", "b", "c"),
          ...contracts("vitality", "2026-01-01", "d", "e", "z"),
        ],
        stageRosters: async () => [
          ...roster("kick-off", "falcons", "a", "b", "c"),
          ...roster("kick-off", "vitality", "d", "e", "f"),
        ],
      }),
    ).resolves.toStrictEqual([
      [1, "new-home", 700],
      [2, "vitality", 328],
    ]);
  });

  it("ranks a region among the teams whose last regional league is its own", async () => {
    const service = new RankingService(
      sourcesOf({
        activeContracts: async () => [
          ...contracts("falcons", "2026-01-01", "a", "b", "c"),
          ...contracts("vitality", "2026-01-01", "d", "e", "f"),
        ],
        latestLeagues: async (teamIds) =>
          teamIds.map((teamId) => ({
            leagueSlug: teamId === "vitality" ? "rl-eu-rlcs" : "rl-rlcs-mena",
            teamId,
          })),
      }),
      weights,
    );

    const regional = async (region: RankingRegion) => {
      const { entries } = await service.ranking(NOW, region);

      return entries.map(({ rank, team, points }) => [rank, team.slug, points]);
    };

    await expect(regional("eu")).resolves.toStrictEqual([[1, "vitality", 490]]);
    await expect(regional("mena")).resolves.toStrictEqual([[1, "falcons", 700]]);
    await expect(regional("na")).resolves.toStrictEqual([]);
  });

  it("names the team the result was earned with and the current players", async () => {
    const service = new RankingService(
      sourcesOf({
        activeContracts: async () => contracts("new-home", "2026-12-05", "a", "b", "c"),
        lineups: async () => roster("kick-off", "falcons", "a", "b", "c"),
      }),
      weights,
    );

    const { entries } = await service.ranking(NOW);
    expect(entries).toMatchObject([
      {
        players: [{ slug: "a" }, { slug: "b" }, { slug: "c" }],
        results: [{ event: { slug: "kick-off" }, place: 1, points: 700, teamName: "FALCONS" }],
        team: { slug: "new-home" },
      },
    ]);
    expect(entries[0]?.team).not.toHaveProperty("id");
  });

  it("lists a team's results from the newest to the oldest, whatever their points", async () => {
    const service = new RankingService(
      sourcesOf({
        activeContracts: async () => contracts("falcons", "2026-01-01", "a", "b", "c"),
        events: async () => [
          event("older", "2026-11-01T20:00:00Z"),
          event("newer", "2026-12-01T20:00:00Z"),
        ],
        series: async () => [
          final("older", "falcons", "vitality"),
          final("newer", "vitality", "falcons"),
        ],
      }),
      weights,
    );

    const { entries } = await service.ranking(NOW);
    expect(entries[0]?.results.map(({ event: { slug }, points }) => [slug, points])).toStrictEqual([
      ["newer", 490],
      ["older", 700],
    ]);
  });

  it("falls back to the contracts open when the event ended", async () => {
    await expect(
      standings({
        activeContracts: async () => contracts("falcons", "2026-01-01", "a", "b", "c"),
      }),
    ).resolves.toStrictEqual([[1, "falcons", 700]]);
    await expect(
      standings({
        activeContracts: async () => contracts("falcons", "2026-12-05", "a", "b", "c"),
      }),
    ).resolves.toStrictEqual([]);
  });

  it("shares a rank between teams with equal points", async () => {
    await expect(
      standings({
        activeContracts: async () => [
          ...contracts("falcons", "2026-01-01", "a", "b", "c"),
          ...contracts("vitality", "2026-01-01", "d", "e", "f"),
          ...contracts("nrg", "2026-01-01", "g", "h", "i"),
        ],
        events: async () => [
          event("kick-off", "2026-12-01T20:00:00Z"),
          event("major", "2026-12-02T20:00:00Z"),
        ],
        series: async () => [
          final("kick-off", "falcons", "nrg"),
          final("major", "vitality", "other"),
        ],
      }),
    ).resolves.toStrictEqual([
      [1, "falcons", 700],
      [1, "vitality", 700],
      [3, "nrg", 490],
    ]);
  });

  it("ignores unclassified events and lists the teams without a known roster", async () => {
    const service = new RankingService(
      sourcesOf({
        activeContracts: async () => contracts("falcons", "2026-01-01", "a", "b", "c"),
        events: async () => [
          event("kick-off", "2026-12-01T20:00:00Z"),
          event("showmatch", "2026-12-02T20:00:00Z", null),
        ],
      }),
      weights,
    );

    await expect(service.events(NOW)).resolves.toMatchObject([
      { categoryId: MAJOR, id: "kick-off", missingRosters: ["VITALITY"] },
      { categoryId: null, id: "showmatch", missingRosters: [] },
    ]);
  });
});

describe(RankingWeightsService, () => {
  it("refuses a result that expires before it starts fading", async () => {
    await expect(
      new RankingWeightsService(weights).updateSettings({ ...settings, fullMonths: 12 }),
    ).rejects.toThrow(InvalidInputError);
  });

  it("refuses unknown events and categories", async () => {
    const service = new RankingWeightsService(weights);
    await expect(service.classifyEvent("unknown", MAJOR)).rejects.toThrow(NotFoundError);
    await expect(service.classifyEvent("kick-off", "unknown")).rejects.toThrow(NotFoundError);
    await expect(service.removeCategory("unknown")).rejects.toThrow(NotFoundError);
    await expect(service.classifyEvent("kick-off", null)).resolves.toBeUndefined();
  });
});
