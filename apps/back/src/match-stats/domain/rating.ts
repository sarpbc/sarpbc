import type { TournamentFormat } from "@sarpbc/types";

/**
 * Sums over the replays Ballchasing reported play time and stats for, so every input covers the
 * same minutes.
 */
export interface RatingInputs {
  seconds: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  /** Goals conceded while the player was the last defender. */
  goalsConcededAsLastDefender: number;
  secondsBehindBall: number;
  secondsOffensiveThird: number;
  smallPadsStolen: number;
  demolitionsTaken: number;
  /** The player's team goals minus the opponent's, over the player's replays. */
  goalDifference: number;
  /** Each opponent's goal difference per 5 minutes over the event, times the seconds played against it. */
  opponentStrength: number;
}

/** The baseline is measured on 3v3 games, so only they are rated. */
export const RATED_FORMAT = "3v3" satisfies TournamentFormat;

const PER_FIVE_MINUTES = 300;

type ProcessStat =
  | "shots"
  | "secondsBehindBall"
  | "saves"
  | "smallPadsStolen"
  | "demolitionsTaken"
  | "secondsOffensiveThird";

/**
 * Goal difference a team gains per 5 minutes for each extra unit per 5 minutes of a stat, fitted
 * with a ridge regression on the team totals of 14 RLCS events, the Majors and World Championships
 * from 2023 to 2026, the 2027 Club season and the 2027 Kick-Off.
 */
export const PROCESS_WEIGHTS = {
  demolitionsTaken: -0.0464,
  saves: 0.142,
  secondsBehindBall: 0.0152,
  secondsOffensiveThird: 0.00518,
  shots: 0.267,
  smallPadsStolen: 0.000651,
} as const satisfies Record<ProcessStat, number>;

/**
 * What an average player does per 5 minutes on those events. Fixed, so a rating never depends on
 * the other rows it is shown with; recalibrating it is a new rating version.
 */
export const RATING_BASELINE = {
  assists: 0.404,
  demolitionsTaken: 1.1299,
  goals: 0.5104,
  goalsConcededAsLastDefender: 0.5104,
  saves: 1.4048,
  secondsBehindBall: 214.39,
  secondsOffensiveThird: 61.442,
  shots: 2.2552,
  smallPadsStolen: 18.499,
} as const satisfies Record<
  ProcessStat | "goals" | "assists" | "goalsConcededAsLastDefender",
  number
>;

/** Turns goals per 5 minutes into rating points, for a standard deviation of about 0.15. */
export const RATING_SCALE = 0.454;

const PROCESS_STATS = [
  "shots",
  "secondsBehindBall",
  "saves",
  "smallPadsStolen",
  "demolitionsTaken",
  "secondsOffensiveThird",
] as const satisfies readonly ProcessStat[];

const INPUTS = [
  "seconds",
  "goals",
  "assists",
  "goalsConcededAsLastDefender",
  "goalDifference",
  "opponentStrength",
  ...PROCESS_STATS,
] as const satisfies readonly (keyof RatingInputs)[];

export const emptyRatingInputs = () =>
  ({
    assists: 0,
    demolitionsTaken: 0,
    goalDifference: 0,
    goals: 0,
    goalsConcededAsLastDefender: 0,
    opponentStrength: 0,
    saves: 0,
    seconds: 0,
    secondsBehindBall: 0,
    secondsOffensiveThird: 0,
    shots: 0,
    smallPadsStolen: 0,
  }) satisfies RatingInputs;

export const addRatingInputs = (into: RatingInputs, from: RatingInputs) => {
  for (const key of INPUTS) {
    into[key] += from[key];
  }
};

/**
 * Goals per 5 minutes the player adds over an average one, as the mean of three estimates: goals
 * scored and assisted minus goals conceded as last defender, the goal difference the player's
 * shots, positioning, saves, steals and survival predict, and a third of the team's goal
 * difference corrected for the strength of its opponents.
 */
export const impact = (inputs: RatingInputs) => {
  const rate = (value: number) => (value / inputs.seconds) * PER_FIVE_MINUTES;

  const plusMinus =
    rate(inputs.goals) -
    RATING_BASELINE.goals +
    0.5 * (rate(inputs.assists) - RATING_BASELINE.assists) -
    (rate(inputs.goalsConcededAsLastDefender) - RATING_BASELINE.goalsConcededAsLastDefender);

  let predicted = 0;

  for (const stat of PROCESS_STATS) {
    predicted += PROCESS_WEIGHTS[stat] * (rate(inputs[stat]) - RATING_BASELINE[stat]);
  }

  const team = (rate(inputs.goalDifference) + inputs.opponentStrength / inputs.seconds) / 3;

  return (plusMinus + predicted + team) / 2;
};

/**
 * One plus the scaled impact, or null without timed play: an average player rates 1. Linear in the
 * inputs, so the rating of several games is the average of their ratings weighted by play time.
 */
export const rating = (inputs: RatingInputs) =>
  inputs.seconds === 0 ? null : Math.round((1 + RATING_SCALE * impact(inputs)) * 100) / 100;
