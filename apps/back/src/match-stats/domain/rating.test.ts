import { describe, expect, it } from "vitest";
import { RATING_MIN_SECONDS, RATING_WEIGHTS, emptyRatingInputs, ratings } from "./rating";
import type { RatingInputs } from "./rating";

const inputs = (overrides: Partial<RatingInputs>) => ({ ...emptyRatingInputs(), ...overrides });

const GAME = 300;

describe(ratings, () => {
  it("weighs to one", () => {
    expect(Object.values(RATING_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBeCloseTo(1);
  });

  it("rates identical players at one", () => {
    const player = inputs({
      assists: 2,
      demolitions: 1,
      goals: 3,
      possessionSeconds: 90,
      saves: 4,
      seconds: 4 * GAME,
      shots: 8,
      stolenBigPads: 5,
      touches: 120,
    });

    expect(ratings([player, { ...player }])).toStrictEqual([1, 1]);
  });

  it("compares rates per second, not totals", () => {
    const short = inputs({ goals: 2, seconds: 2 * GAME });
    const long = inputs({ goals: 4, seconds: 4 * GAME });

    expect(ratings([short, long])).toStrictEqual([1, 1]);
  });

  it("rewards a better rate in proportion to the component's weight", () => {
    const [scorer, other] = ratings([
      inputs({ goals: 5, saves: 2, seconds: 4 * GAME }),
      inputs({ goals: 3, saves: 2, seconds: 4 * GAME }),
    ]);

    expect(RATING_WEIGHTS.goals).toBe(0.25);
    expect(scorer).toBe(1.06);
    expect(other).toBe(0.94);
  });

  it("leaves players with too little analysed play unrated", () => {
    expect(
      ratings([inputs({ goals: 1, seconds: RATING_MIN_SECONDS - 1 }), inputs({ seconds: 0 })]),
    ).toStrictEqual([null, null]);
  });
});
