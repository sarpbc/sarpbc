import type { TournamentFormat } from "@sarpbc/types";

/** Sums over the replays Ballchasing reported play time for, so every input covers the same minutes. */
export interface RatingInputs {
  seconds: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demolitions: number;
  score: number;
  stolenBigPads: number;
}

/** The baseline is measured on 3v3 games, so only they are rated. */
export const RATED_FORMAT = "3v3" satisfies TournamentFormat;

export type RatingComponent = Exclude<keyof RatingInputs, "seconds">;

/** Version 2 weights; they sum to 1 so a player at the baseline rate of everything rates 1. */
export const RATING_WEIGHTS = {
  assists: 0.15,
  demolitions: 0.05,
  goals: 0.25,
  saves: 0.2,
  score: 0.2,
  shots: 0.1,
  stolenBigPads: 0.05,
} as const satisfies Record<RatingComponent, number>;

/**
 * What an average player does per second of a 3v3 game, measured over the 14,466 player games of
 * every RLCS Major and World Championship from 2023 to 2026 and the RLCS 2027 Club season. Fixed,
 * so a rating never depends on the other rows it is shown with; recalibrating it is a new rating
 * version.
 */
export const RATING_BASELINE = {
  assists: 0.001356,
  demolitions: 0.003748,
  goals: 0.001714,
  saves: 0.004664,
  score: 1.013,
  shots: 0.007517,
  stolenBigPads: 0.01051,
} as const satisfies Record<RatingComponent, number>;

const COMPONENTS = [
  "goals",
  "assists",
  "saves",
  "shots",
  "demolitions",
  "score",
  "stolenBigPads",
] as const satisfies readonly RatingComponent[];

export const emptyRatingInputs = () =>
  ({
    assists: 0,
    demolitions: 0,
    goals: 0,
    saves: 0,
    score: 0,
    seconds: 0,
    shots: 0,
    stolenBigPads: 0,
  }) satisfies RatingInputs;

export const addRatingInputs = (into: RatingInputs, from: RatingInputs) => {
  into.seconds += from.seconds;

  for (const component of COMPONENTS) {
    into[component] += from[component];
  }
};

/**
 * The weighted sum of each component's rate per second over its baseline rate, or null without
 * timed play. Linear in the inputs: the rating of several games is the average of their ratings
 * weighted by play time.
 */
export const rating = (inputs: RatingInputs) => {
  if (inputs.seconds === 0) {
    return null;
  }

  let total = 0;

  for (const component of COMPONENTS) {
    total +=
      (RATING_WEIGHTS[component] * inputs[component]) / inputs.seconds / RATING_BASELINE[component];
  }

  return Math.round(total * 100) / 100;
};
