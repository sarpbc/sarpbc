import type { TournamentFormat } from "@sarpbc/types";

export interface RatingInputs {
  seconds: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  goalsConcededAsLastDefender: number;
  secondsBehindBall: number;
  secondsOffensiveThird: number;
  smallPadsStolen: number;
  demolitionsTaken: number;
  goalDifference: number;
  opponentStrength: number;
}

export const RATED_FORMAT = "3v3" satisfies TournamentFormat;

const PER_FIVE_MINUTES = 300;

type ProcessStat =
  | "shots"
  | "secondsBehindBall"
  | "saves"
  | "smallPadsStolen"
  | "demolitionsTaken"
  | "secondsOffensiveThird";

export const PROCESS_WEIGHTS = {
  demolitionsTaken: -0.032,
  saves: 0.139,
  secondsBehindBall: 0.0157,
  secondsOffensiveThird: 0.00505,
  shots: 0.26,
  smallPadsStolen: 0.00111,
} as const satisfies Record<ProcessStat, number>;

export const RATING_BASELINE = {
  assists: 0.4066,
  demolitionsTaken: 1.125,
  goals: 0.5139,
  goalsConcededAsLastDefender: 0.5139,
  saves: 1.3997,
  secondsBehindBall: 214.31,
  secondsOffensiveThird: 61.463,
  shots: 2.255,
  smallPadsStolen: 18.447,
} as const satisfies Record<
  ProcessStat | "goals" | "assists" | "goalsConcededAsLastDefender",
  number
>;

export const RATING_SCALE = 0.449;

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

export const rating = (inputs: RatingInputs) =>
  inputs.seconds === 0 ? null : 1 + RATING_SCALE * impact(inputs);
