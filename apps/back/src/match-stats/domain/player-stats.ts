import type { StatsSelection } from "./stats-period";
import { addRatingInputs, emptyRatingInputs, rating } from "./rating";
import type { RatingInputs } from "./rating";
import type {
  PlayerCareerStats,
  PlayerEventStats,
  PlayerStatCounts,
  PlayerStatLine,
  StatsGrouping,
  TournamentPlayerStats,
  TournamentPlayerStatsResponse,
  TournamentPlayerStatsTeam,
  TournamentEventRef,
} from "@sarpbc/types";

export interface PlayerTally {
  player: TournamentPlayerStats["player"];
  team: TournamentPlayerStatsTeam;
  games: number;
  totals: PlayerStatCounts;
  teamGoals: number;
  lastPlayedAt: Date | null;
  rating: RatingInputs;
}

export interface PlayerEventTally {
  event: TournamentEventRef;
  team: TournamentPlayerStatsTeam;
  games: number;
  totals: PlayerStatCounts;
  teamGoals: number;
  lastPlayedAt: Date | null;
  rating: RatingInputs;
}

export interface PlayerStatsSummary {
  games: number;
  unlinkedAccounts: number;
  tallies: readonly PlayerTally[];
}

export interface StatsMinGames {
  count: number;
  /** Applies to each player over every team, or to each player and team pair. */
  per: StatsGrouping;
}

export type StatsScope =
  | { kind: "tournaments"; ids: string[] }
  | {
      kind: "redistributable";
      selection: StatsSelection;
      minGames: StatsMinGames;
    };

const COUNTS = ["goals", "assists", "saves", "shots", "demolitions"] as const;

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;

  return Math.round(value * factor) / factor;
};

const percentage = (part: number, whole: number) =>
  whole === 0 ? null : round((part * 100) / whole, 1);

const emptyCounts = () =>
  ({
    assists: 0,
    demolitions: 0,
    goals: 0,
    saves: 0,
    shots: 0,
  }) satisfies PlayerStatCounts;

interface PlayerRow {
  player: PlayerTally["player"];
  teams: Map<string, Pick<PlayerTally, "team" | "lastPlayedAt">>;
  games: number;
  totals: PlayerStatCounts;
  teamGoals: number;
  rating: RatingInputs;
}

const playedTime = (date: Date | null) => date?.getTime() ?? Number.NEGATIVE_INFINITY;

const statLine = (
  games: number,
  totals: PlayerStatCounts,
  teamGoals: number,
  inputs: RatingInputs,
) => {
  const perGame = emptyCounts();

  for (const count of COUNTS) {
    perGame[count] = games === 0 ? 0 : round(totals[count] / games, 2);
  }

  return {
    games,
    goalParticipation: percentage(totals.goals + totals.assists, teamGoals),
    perGame,
    rating: rating(inputs),
    shootingPercentage: percentage(totals.goals, totals.shots),
    totals,
  } satisfies PlayerStatLine;
};

const latestFirst = (teams: Map<string, Pick<PlayerTally, "team" | "lastPlayedAt">>) =>
  [...teams.values()]
    .toSorted((a, b) => playedTime(b.lastPlayedAt) - playedTime(a.lastPlayedAt))
    .map(({ team }) => team);

const toStats = ({ player, teams, games, totals, teamGoals, rating: inputs }: PlayerRow) =>
  ({
    ...statLine(games, totals, teamGoals, inputs),
    player,
    teams: latestFirst(teams),
  }) satisfies TournamentPlayerStats;

const teamKey = (team: PlayerTally["team"]) => team.id ?? team.name;

const rowKey = (tally: PlayerTally, by: StatsGrouping) => {
  switch (by) {
    case "player": {
      return tally.player.id;
    }

    case "team": {
      return JSON.stringify([tally.player.id, teamKey(tally.team)]);
    }

    default: {
      const exhaustive: never = by;

      return exhaustive;
    }
  }
};

type Tallied = Pick<PlayerRow, "teams" | "games" | "totals" | "teamGoals" | "rating">;

const add = (row: Tallied, tally: Omit<PlayerTally, "player">) => {
  row.games += tally.games;
  row.teamGoals += tally.teamGoals;
  addRatingInputs(row.rating, tally.rating);

  for (const count of COUNTS) {
    row.totals[count] += tally.totals[count];
  }

  const key = teamKey(tally.team);
  const known = row.teams.get(key);

  if (!known || playedTime(tally.lastPlayedAt) > playedTime(known.lastPlayedAt)) {
    row.teams.set(key, { lastPlayedAt: tally.lastPlayedAt, team: tally.team });
  }
};

export const playerStatsResponse = (
  { games, unlinkedAccounts, tallies }: PlayerStatsSummary,
  by: StatsGrouping,
) => {
  const rows = new Map<string, PlayerRow>();

  for (const tally of tallies) {
    const key = rowKey(tally, by);
    let row = rows.get(key);

    if (!row) {
      row = {
        games: 0,
        player: tally.player,
        rating: emptyRatingInputs(),
        teamGoals: 0,
        teams: new Map(),
        totals: emptyCounts(),
      };
      rows.set(key, row);
    }

    add(row, tally);
  }

  return {
    games,
    players: [...rows.values()]
      .map(toStats)
      .toSorted(
        (a, b) =>
          a.player.name.localeCompare(b.player.name) ||
          (a.teams[0]?.name ?? "").localeCompare(b.teams[0]?.name ?? ""),
      ),
    unlinkedAccounts,
  } satisfies TournamentPlayerStatsResponse;
};

interface EventRow extends Tallied {
  event: TournamentEventRef;
  lastPlayedAt: Date | null;
}

export const playerCareerStats = (tallies: readonly PlayerEventTally[]) => {
  const events = new Map<string, EventRow>();
  const career = { games: 0, rating: emptyRatingInputs(), teamGoals: 0, totals: emptyCounts() };

  for (const tally of tallies) {
    let row = events.get(tally.event.id);

    if (!row) {
      row = {
        event: tally.event,
        games: 0,
        lastPlayedAt: null,
        rating: emptyRatingInputs(),
        teamGoals: 0,
        teams: new Map(),
        totals: emptyCounts(),
      };
      events.set(tally.event.id, row);
    }

    add(row, tally);

    if (playedTime(tally.lastPlayedAt) > playedTime(row.lastPlayedAt)) {
      row.lastPlayedAt = tally.lastPlayedAt;
    }

    career.games += tally.games;
    career.teamGoals += tally.teamGoals;
    addRatingInputs(career.rating, tally.rating);

    for (const count of COUNTS) {
      career.totals[count] += tally.totals[count];
    }
  }

  return {
    career: statLine(career.games, career.totals, career.teamGoals, career.rating),
    events: [...events.values()]
      .toSorted(
        (a, b) =>
          playedTime(b.lastPlayedAt) - playedTime(a.lastPlayedAt) ||
          a.event.name.localeCompare(b.event.name),
      )
      .map(
        ({ event, teams, games, totals, teamGoals, lastPlayedAt, rating: inputs }) =>
          ({
            ...statLine(games, totals, teamGoals, inputs),
            event,
            lastPlayedAt: lastPlayedAt?.toISOString() ?? null,
            teams: latestFirst(teams),
          }) satisfies PlayerEventStats,
      ),
  } satisfies PlayerCareerStats;
};
