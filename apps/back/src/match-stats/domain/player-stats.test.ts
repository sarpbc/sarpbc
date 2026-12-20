import { describe, expect, it } from "vitest";
import { playerCareerStats, playerStatsResponse } from "./player-stats";
import type { PlayerEventTally, PlayerTally } from "./player-stats";
import { emptyRatingInputs, rating } from "./rating";

const noLogos = { darkModeImageUrl: null, imageUrl: null, logoDarkUrl: null, logoLightUrl: null };

const vitality = { ...noLogos, id: "team-vit", name: "Vitality", slug: "vitality" };

const solary = { ...noLogos, id: "team-sly", name: "Solary", slug: "solary" };

const zen = { currentTeam: null, id: "zen", name: "zen", nationality: null, slug: "zen" };

const kaydop = {
  currentTeam: null,
  id: "kaydop",
  name: "Kaydop",
  nationality: null,
  slug: "kaydop",
};

const tally = (
  player: PlayerTally["player"],
  team: PlayerTally["team"],
  games: number,
  teamGoals: number,
  [goals, assists, saves, shots, demolitions]: [number, number, number, number, number],
  lastPlayedAt: string | null = null,
) => ({
  games,
  lastPlayedAt: lastPlayedAt === null ? null : new Date(lastPlayedAt),
  player,
  rating: emptyRatingInputs(),
  team,
  teamGoals,
  totals: { assists, demolitions, goals, saves, shots },
});

const analysed = (goals: number) => ({
  ...emptyRatingInputs(),
  goals,
  saves: 2,
  seconds: 900,
});

describe(playerStatsResponse, () => {
  it("derives averages and percentages from each player's totals", () => {
    const stats = playerStatsResponse(
      {
        games: 3,
        tallies: [
          tally(zen, vitality, 3, 5, [2, 3, 5, 5, 4]),
          tally(kaydop, solary, 2, 5, [4, 1, 4, 7, 2]),
        ],
        unlinkedAccounts: 1,
      },
      "team",
    );

    expect(stats).toStrictEqual({
      games: 3,
      players: [
        {
          games: 2,
          goalParticipation: 100,
          perGame: { assists: 0.5, demolitions: 1, goals: 2, saves: 2, shots: 3.5 },
          player: kaydop,
          rating: null,
          shootingPercentage: 57.1,
          teams: [solary],
          totals: { assists: 1, demolitions: 2, goals: 4, saves: 4, shots: 7 },
        },
        {
          games: 3,
          goalParticipation: 100,
          perGame: { assists: 1, demolitions: 1.33, goals: 0.67, saves: 1.67, shots: 1.67 },
          player: zen,
          rating: null,
          shootingPercentage: 40,
          teams: [vitality],
          totals: { assists: 3, demolitions: 4, goals: 2, saves: 5, shots: 5 },
        },
      ],
      unlinkedAccounts: 1,
    });
  });

  it("keeps a stand-in apart from their own team when grouped by team", () => {
    const stats = playerStatsResponse(
      {
        games: 3,
        tallies: [
          tally(kaydop, solary, 2, 3, [1, 0, 1, 3, 0]),
          tally(kaydop, vitality, 1, 3, [2, 1, 0, 3, 0]),
        ],
        unlinkedAccounts: 0,
      },
      "team",
    );

    expect(
      stats.players.map(({ teams, games, totals, goalParticipation }) => ({
        games,
        goalParticipation,
        goals: totals.goals,
        team: teams.map(({ name }) => name).join(", "),
      })),
    ).toStrictEqual([
      { games: 2, goalParticipation: 33.3, goals: 1, team: "Solary" },
      { games: 1, goalParticipation: 100, goals: 2, team: "Vitality" },
    ]);
  });

  it("sums a player over every team, latest team first, when grouped by player", () => {
    const stats = playerStatsResponse(
      {
        games: 5,
        tallies: [
          tally(kaydop, vitality, 2, 4, [2, 1, 2, 4, 0], "2023-03-01"),
          tally(kaydop, solary, 3, 6, [1, 1, 3, 6, 3], "2024-05-01"),
          tally(zen, vitality, 1, 2, [1, 0, 0, 2, 0], "2024-01-01"),
        ],
        unlinkedAccounts: 0,
      },
      "player",
    );

    expect(stats.players).toStrictEqual([
      {
        games: 5,
        goalParticipation: 50,
        perGame: { assists: 0.4, demolitions: 0.6, goals: 0.6, saves: 1, shots: 2 },
        player: kaydop,
        rating: null,
        shootingPercentage: 30,
        teams: [solary, vitality],
        totals: { assists: 2, demolitions: 3, goals: 3, saves: 5, shots: 10 },
      },
      expect.objectContaining({ games: 1, player: zen, teams: [vitality] }),
    ]);
  });

  it("merges teamless lineups of the same name across stages", () => {
    const duo = { ...noLogos, id: null, name: "zen / Kaydop", slug: null };

    const stats = playerStatsResponse(
      {
        games: 2,
        tallies: [
          tally(zen, duo, 1, 1, [1, 0, 0, 1, 0]),
          tally(zen, { ...duo }, 1, 2, [1, 1, 0, 2, 0]),
        ],
        unlinkedAccounts: 0,
      },
      "team",
    );

    expect(stats.players).toMatchObject([
      { games: 2, goalParticipation: 100, teams: [duo], totals: { goals: 2 } },
    ]);
  });

  it("returns null percentages without shots or team goals", () => {
    const [row] = playerStatsResponse(
      {
        games: 1,
        tallies: [tally(zen, vitality, 1, 0, [0, 0, 2, 0, 0])],
        unlinkedAccounts: 0,
      },
      "player",
    ).players;

    expect(row).toMatchObject({ goalParticipation: null, shootingPercentage: null });
  });

  it("rates each row from the timed replays of every team", () => {
    const { players } = playerStatsResponse(
      {
        games: 6,
        tallies: [
          { ...tally(zen, vitality, 3, 5, [5, 0, 2, 5, 0]), rating: analysed(5) },
          { ...tally(zen, solary, 3, 5, [0, 0, 2, 5, 0]), rating: analysed(0) },
          { ...tally(kaydop, solary, 3, 5, [4, 0, 2, 5, 0]), rating: analysed(4) },
        ],
        unlinkedAccounts: 0,
      },
      "player",
    );

    expect(players.map((row) => [row.player.id, row.rating])).toStrictEqual([
      ["kaydop", rating(analysed(4))],
      ["zen", rating({ ...analysed(5), saves: 4, seconds: 1800 })],
    ]);
  });

  it("returns no rows and no games when nothing was imported", () => {
    expect(
      playerStatsResponse({ games: 0, tallies: [], unlinkedAccounts: 0 }, "player"),
    ).toStrictEqual({
      games: 0,
      players: [],
      unlinkedAccounts: 0,
    });
  });
});

const worlds = { id: "worlds", name: "RLCS Worlds", slug: "rlcs-worlds" };
const major = { id: "major", name: "RLCS Major", slug: "rlcs-major" };

const eventTally = (
  event: PlayerEventTally["event"],
  team: PlayerEventTally["team"],
  games: number,
  teamGoals: number,
  [goals, assists, saves, shots, demolitions]: [number, number, number, number, number],
  lastPlayedAt: string | null,
) => ({
  event,
  games,
  lastPlayedAt: lastPlayedAt === null ? null : new Date(lastPlayedAt),
  rating: emptyRatingInputs(),
  team,
  teamGoals,
  totals: { assists, demolitions, goals, saves, shots },
});

describe(playerCareerStats, () => {
  it("sums a career and breaks it down by event, most recent first", () => {
    const stats = playerCareerStats([
      eventTally(major, solary, 4, 10, [4, 2, 6, 10, 1], "2026-03-01T00:00:00.000Z"),
      eventTally(worlds, vitality, 3, 6, [2, 1, 3, 5, 2], "2026-09-01T00:00:00.000Z"),
      eventTally(worlds, solary, 1, 2, [1, 0, 1, 1, 0], "2026-08-01T00:00:00.000Z"),
    ]);

    expect(stats).toStrictEqual({
      career: {
        games: 8,
        goalParticipation: 55.6,
        perGame: { assists: 0.38, demolitions: 0.38, goals: 0.88, saves: 1.25, shots: 2 },
        rating: null,
        shootingPercentage: 43.8,
        totals: { assists: 3, demolitions: 3, goals: 7, saves: 10, shots: 16 },
      },
      events: [
        {
          event: worlds,
          games: 4,
          goalParticipation: 50,
          lastPlayedAt: "2026-09-01T00:00:00.000Z",
          perGame: { assists: 0.25, demolitions: 0.5, goals: 0.75, saves: 1, shots: 1.5 },
          rating: null,
          shootingPercentage: 50,
          teams: [vitality, solary],
          totals: { assists: 1, demolitions: 2, goals: 3, saves: 4, shots: 6 },
        },
        {
          event: major,
          games: 4,
          goalParticipation: 60,
          lastPlayedAt: "2026-03-01T00:00:00.000Z",
          perGame: { assists: 0.5, demolitions: 0.25, goals: 1, saves: 1.5, shots: 2.5 },
          rating: null,
          shootingPercentage: 40,
          teams: [solary],
          totals: { assists: 2, demolitions: 1, goals: 4, saves: 6, shots: 10 },
        },
      ],
    });
  });

  it("returns an empty career for a player without games", () => {
    expect(playerCareerStats([])).toStrictEqual({
      career: {
        games: 0,
        goalParticipation: null,
        perGame: { assists: 0, demolitions: 0, goals: 0, saves: 0, shots: 0 },
        rating: null,
        shootingPercentage: null,
        totals: { assists: 0, demolitions: 0, goals: 0, saves: 0, shots: 0 },
      },
      events: [],
    });
  });
});
