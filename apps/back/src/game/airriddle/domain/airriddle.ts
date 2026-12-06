export enum AirRiddleResultEnum {
  CORRECT = "correct",
  MISPLACED = "misplaced",
  INCORRECT = "incorrect",
}

export interface DailyRiddle {
  id: string;
  playerId: string;
  playerName: string;
  createdAt: Date;
}

export const evaluateGuess = (guess: string, answer: string) => {
  const results: AirRiddleResultEnum[] = Array.from({ length: guess.length });
  const letters: (string | null)[] = answer.split("");

  for (let i = 0; i < guess.length; i += 1) {
    if (guess[i] === answer[i]) {
      results[i] = AirRiddleResultEnum.CORRECT;
      letters[i] = null;
    }
  }

  for (let i = 0; i < guess.length; i += 1) {
    if (results[i] === undefined) {
      const found = letters.indexOf(guess[i]);

      if (found === -1) {
        results[i] = AirRiddleResultEnum.INCORRECT;
      } else {
        results[i] = AirRiddleResultEnum.MISPLACED;
        letters[found] = null;
      }
    }
  }

  return results;
};
