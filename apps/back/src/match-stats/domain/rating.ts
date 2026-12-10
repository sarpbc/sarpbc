/** Sums over the replays the worker analysed, so every input covers the same minutes. */
export interface RatingInputs {
  seconds: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demolitions: number;
  touches: number;
  possessionSeconds: number;
  stolenBigPads: number;
}

export type RatingComponent = Exclude<keyof RatingInputs, "seconds">;

/** Version 0 weights; they sum to 1 so a player at the population rate of everything rates 1. */
export const RATING_WEIGHTS = {
  assists: 0.15,
  demolitions: 0.05,
  goals: 0.25,
  possessionSeconds: 0.1,
  saves: 0.2,
  shots: 0.1,
  stolenBigPads: 0.05,
  touches: 0.1,
} as const satisfies Record<RatingComponent, number>;

const COMPONENTS = [
  "goals",
  "assists",
  "saves",
  "shots",
  "demolitions",
  "touches",
  "possessionSeconds",
  "stolenBigPads",
] as const satisfies readonly RatingComponent[];

/** Ten minutes, about two games, before a rating means anything. */
export const RATING_MIN_SECONDS = 600;

export const emptyRatingInputs = () =>
  ({
    assists: 0,
    demolitions: 0,
    goals: 0,
    possessionSeconds: 0,
    saves: 0,
    seconds: 0,
    shots: 0,
    stolenBigPads: 0,
    touches: 0,
  }) satisfies RatingInputs;

export const addRatingInputs = (into: RatingInputs, from: RatingInputs) => {
  into.seconds += from.seconds;

  for (const component of COMPONENTS) {
    into[component] += from[component];
  }
};

/**
 * Rates each row against the pooled per-second rates of all rows: the weighted sum of its rate of
 * each component divided by the population rate. A component nobody recorded counts as average.
 */
export const ratings = (rows: readonly RatingInputs[]) => {
  const pool = emptyRatingInputs();

  for (const row of rows) {
    addRatingInputs(pool, row);
  }

  return rows.map((row) => {
    if (row.seconds < RATING_MIN_SECONDS || pool.seconds === 0) {
      return null;
    }

    let rating = 0;

    for (const component of COMPONENTS) {
      const populationRate = pool[component] / pool.seconds;
      const relative = populationRate === 0 ? 1 : row[component] / row.seconds / populationRate;
      rating += RATING_WEIGHTS[component] * relative;
    }

    return Math.round(rating * 100) / 100;
  });
};
