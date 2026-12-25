import { describe, expect, it } from "vitest";
import {
  PROCESS_WEIGHTS,
  RATING_BASELINE,
  RATING_SCALE,
  addRatingInputs,
  emptyRatingInputs,
  rating,
} from "./rating";
import type { RatingInputs } from "./rating";

const inputs = (overrides: Partial<RatingInputs>) => ({ ...emptyRatingInputs(), ...overrides });

const FIVE_MINUTES = 300;

const average = (seconds: number) => {
  const games = seconds / FIVE_MINUTES;

  return inputs({
    assists: RATING_BASELINE.assists * games,
    demolitionsTaken: RATING_BASELINE.demolitionsTaken * games,
    goals: RATING_BASELINE.goals * games,
    goalsConcededAsLastDefender: RATING_BASELINE.goalsConcededAsLastDefender * games,
    saves: RATING_BASELINE.saves * games,
    seconds,
    secondsBehindBall: RATING_BASELINE.secondsBehindBall * games,
    secondsOffensiveThird: RATING_BASELINE.secondsOffensiveThird * games,
    shots: RATING_BASELINE.shots * games,
    smallPadsStolen: RATING_BASELINE.smallPadsStolen * games,
  });
};

const KICK_OFF_2027 = {
  Atow: {
    assists: 12,
    demolitionsTaken: 25,
    goalDifference: 33,
    goals: 18,
    goalsConcededAsLastDefender: 14,
    opponentStrength: 163.9,
    saves: 32,
    seconds: 7503.2,
    secondsBehindBall: 5499,
    secondsOffensiveThird: 1740.7,
    shots: 69,
    smallPadsStolen: 666,
  },
  Diaz: {
    assists: 12,
    demolitionsTaken: 40,
    goalDifference: 29,
    goals: 19,
    goalsConcededAsLastDefender: 9,
    opponentStrength: -112.4,
    saves: 48,
    seconds: 10_836.1,
    secondsBehindBall: 7892.4,
    secondsOffensiveThird: 2458.6,
    shots: 87,
    smallPadsStolen: 762,
  },
  Firstkiller: {
    assists: 10,
    demolitionsTaken: 26,
    goalDifference: 8,
    goals: 13,
    goalsConcededAsLastDefender: 7,
    opponentStrength: 1043.2,
    saves: 24,
    seconds: 5671,
    secondsBehindBall: 4179.9,
    secondsOffensiveThird: 1245.5,
    shots: 52,
    smallPadsStolen: 460,
  },
  Ghaazi: {
    assists: 30,
    demolitionsTaken: 55,
    goalDifference: 30,
    goals: 30,
    goalsConcededAsLastDefender: 20,
    opponentStrength: 5775.8,
    saves: 67,
    seconds: 16_130.3,
    secondsBehindBall: 11_558.1,
    secondsOffensiveThird: 3524.1,
    shots: 123,
    smallPadsStolen: 1041,
  },
  Motta: {
    assists: 5,
    demolitionsTaken: 15,
    goalDifference: 1,
    goals: 13,
    goalsConcededAsLastDefender: 8,
    opponentStrength: 137.4,
    saves: 22,
    seconds: 4641.1,
    secondsBehindBall: 3308.9,
    secondsOffensiveThird: 1030.8,
    shots: 46,
    smallPadsStolen: 305,
  },
  Nwpo: {
    assists: 32,
    demolitionsTaken: 58,
    goalDifference: 30,
    goals: 35,
    goalsConcededAsLastDefender: 25,
    opponentStrength: 5769.8,
    saves: 78,
    seconds: 16_113.5,
    secondsBehindBall: 11_741.8,
    secondsOffensiveThird: 3511.4,
    shots: 161,
    smallPadsStolen: 1212,
  },
  Oski: {
    assists: 18,
    demolitionsTaken: 34,
    goalDifference: 29,
    goals: 19,
    goalsConcededAsLastDefender: 12,
    opponentStrength: -112.6,
    saves: 53,
    seconds: 10_860.9,
    secondsBehindBall: 7924,
    secondsOffensiveThird: 2545.1,
    shots: 89,
    smallPadsStolen: 764,
  },
  Vatira: {
    assists: 14,
    demolitionsTaken: 18,
    goalDifference: 33,
    goals: 22,
    goalsConcededAsLastDefender: 6,
    opponentStrength: 164.5,
    saves: 27,
    seconds: 7527.4,
    secondsBehindBall: 5559.8,
    secondsOffensiveThird: 1671.6,
    shots: 73,
    smallPadsStolen: 515,
  },
  justin: {
    assists: 10,
    demolitionsTaken: 23,
    goalDifference: 8,
    goals: 11,
    goalsConcededAsLastDefender: 8,
    opponentStrength: -2820.3,
    saves: 36,
    seconds: 7159.7,
    secondsBehindBall: 5133.2,
    secondsOffensiveThird: 1735,
    shots: 74,
    smallPadsStolen: 395,
  },
  nass: {
    assists: 15,
    demolitionsTaken: 44,
    goalDifference: 29,
    goals: 24,
    goalsConcededAsLastDefender: 12,
    opponentStrength: -112.4,
    saves: 35,
    seconds: 10_834.2,
    secondsBehindBall: 8001.4,
    secondsOffensiveThird: 2304.6,
    shots: 107,
    smallPadsStolen: 651,
  },
  trk511: {
    assists: 23,
    demolitionsTaken: 66,
    goalDifference: 30,
    goals: 34,
    goalsConcededAsLastDefender: 24,
    opponentStrength: 5756.6,
    saves: 80,
    seconds: 16_076.7,
    secondsBehindBall: 11_776.5,
    secondsOffensiveThird: 3411.4,
    shots: 132,
    smallPadsStolen: 1236,
  },
  zen: {
    assists: 18,
    demolitionsTaken: 25,
    goalDifference: 33,
    goals: 18,
    goalsConcededAsLastDefender: 5,
    opponentStrength: 164,
    saves: 42,
    seconds: 7505.7,
    secondsBehindBall: 5473.3,
    secondsOffensiveThird: 1744.8,
    shots: 80,
    smallPadsStolen: 638,
  },
} satisfies Record<string, RatingInputs>;

describe(rating, () => {
  it("rates the baseline player at one, whatever the play time", () => {
    expect(rating(average(FIVE_MINUTES))).toBeCloseTo(1, 12);
    expect(rating(average(40 * FIVE_MINUTES))).toBeCloseTo(1, 12);
  });

  it("counts a goal scored as much as a goal conceded as last defender", () => {
    const scorer = average(FIVE_MINUTES);
    scorer.goals += 1;
    const culprit = average(FIVE_MINUTES);
    culprit.goalsConcededAsLastDefender += 1;

    expect(rating(scorer)).toBeCloseTo(1 + RATING_SCALE / 2);
    expect(rating(culprit)).toBeCloseTo(1 - RATING_SCALE / 2);
  });

  it("rewards the stats that predict a better goal difference", () => {
    const shooter = average(FIVE_MINUTES);
    shooter.shots += 1;

    expect(rating(shooter)).toBeCloseTo(1 + (RATING_SCALE * PROCESS_WEIGHTS.shots) / 2);
  });

  it("credits the same goal difference more against stronger opponents", () => {
    const winner = inputs({ ...average(FIVE_MINUTES), goalDifference: 1 });
    const strongWinner = inputs({ ...winner, opponentStrength: FIVE_MINUTES });

    expect(rating(winner)).toBeCloseTo(1 + RATING_SCALE / 6);
    expect(rating(strongWinner)).toBeCloseTo(1 + RATING_SCALE / 3);
  });

  it("rates several games at the average of their ratings weighted by play time", () => {
    const good = inputs({ goalDifference: 2, goals: 2, saves: 3, seconds: FIVE_MINUTES });
    const poor = inputs({ goalsConcededAsLastDefender: 2, seconds: 2 * FIVE_MINUTES, shots: 1 });
    const both = emptyRatingInputs();
    addRatingInputs(both, good);
    addRatingInputs(both, poor);

    expect(rating(both)).toBeCloseTo(((rating(good) ?? 0) + 2 * (rating(poor) ?? 0)) / 3, 12);
  });

  it("leaves a player without timed play unrated", () => {
    expect(rating(inputs({ goals: 1 }))).toBeNull();
  });

  it("ranks zen, Vatira, Atow and Nwpo at the top of the 2027 Kick-Off", () => {
    const ranking = Object.entries(KICK_OFF_2027)
      .map(([name, played]) => ({ name, rating: rating(played) ?? 0 }))
      .toSorted((a, b) => b.rating - a.rating)
      .map(({ name }) => name);

    expect(ranking.slice(0, 4).toSorted()).toStrictEqual(["Atow", "Nwpo", "Vatira", "zen"]);
  });
});
