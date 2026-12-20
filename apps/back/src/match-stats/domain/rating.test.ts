import { describe, expect, it } from "vitest";
import {
  RATING_BASELINE,
  RATING_WEIGHTS,
  addRatingInputs,
  emptyRatingInputs,
  rating,
} from "./rating";
import type { RatingInputs } from "./rating";

const inputs = (overrides: Partial<RatingInputs>) => ({ ...emptyRatingInputs(), ...overrides });

const GAME = 300;

const average = (seconds: number) =>
  inputs({
    assists: RATING_BASELINE.assists * seconds,
    demolitions: RATING_BASELINE.demolitions * seconds,
    goals: RATING_BASELINE.goals * seconds,
    saves: RATING_BASELINE.saves * seconds,
    score: RATING_BASELINE.score * seconds,
    seconds,
    shots: RATING_BASELINE.shots * seconds,
    stolenBigPads: RATING_BASELINE.stolenBigPads * seconds,
  });

describe(rating, () => {
  it("weighs to one", () => {
    expect(Object.values(RATING_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
  });

  it("rates the baseline player at one, whatever the play time", () => {
    expect(rating(average(GAME))).toBe(1);
    expect(rating(average(40 * GAME))).toBe(1);
  });

  it("rewards a better rate in proportion to the component's weight", () => {
    const scorer = average(GAME);
    scorer.goals *= 2;

    expect(rating(scorer)).toBe(1 + RATING_WEIGHTS.goals);
  });

  it("rates several games at the average of their ratings weighted by play time", () => {
    const good = inputs({ goals: 2, saves: 3, score: 700, seconds: GAME });
    const poor = inputs({ score: 150, seconds: 2 * GAME, shots: 1 });
    const both = emptyRatingInputs();
    addRatingInputs(both, good);
    addRatingInputs(both, poor);

    expect(rating(both)).toBeCloseTo(((rating(good) ?? 0) + 2 * (rating(poor) ?? 0)) / 3, 1);
  });

  it("leaves a player without timed play unrated", () => {
    expect(rating(inputs({ goals: 1 }))).toBeNull();
  });
});
