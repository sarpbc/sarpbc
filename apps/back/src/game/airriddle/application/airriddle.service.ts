import { evaluateGuess } from "../domain/airriddle";
import { AirRiddleResultEnum } from "../domain/airriddle-result.enum";
import type { DailyRiddles, RiddlePlayers, RiddleRuntime } from "./ports";

export class AirRiddleService {
  constructor(
    private readonly riddles: DailyRiddles,
    private readonly players: RiddlePlayers,
    private readonly runtime: RiddleRuntime,
  ) {}
  async getTodaysRiddle() {
    return (
      (await this.riddles.findTodaysRiddle(this.runtime.dayStart())) ??
      (await this.createAirRiddle())
    );
  }
  async guess(guess: string, last?: boolean) {
    const players = await this.players.find({ name: guess });

    if (!players.some((p) => p.name.toUpperCase() === guess.toUpperCase())) {
      return { error: "playerNotFound", results: [] };
    }

    const riddle = await this.getTodaysRiddle();

    if (!riddle) {
      throw new Error("Failed to create AirRiddle");
    }

    const results = evaluateGuess(guess.toUpperCase(), riddle.playerName.toUpperCase());
    const revealed = results.every((r) => r === AirRiddleResultEnum.CORRECT) || last === true;

    return {
      answer: revealed
        ? { name: riddle.playerName, player: await this.players.findById(riddle.playerId) }
        : undefined,
      results,
    };
  }
  async createAirRiddle() {
    try {
      if (await this.riddles.findTodaysRiddle(this.runtime.dayStart())) {
        return null;
      }

      const player = await this.players.getRandomPlayer();

      if (!player) {
        this.runtime.skipped();

        return null;
      }

      const riddle = {
        createdAt: this.runtime.now(),
        id: this.runtime.id(),
        playerId: player.id,
        playerName: player.name,
      };

      await this.riddles.save(riddle);

      return riddle;
    } catch (error) {
      this.runtime.error(error instanceof Error ? error : new Error(String(error)));

      return null;
    }
  }
}
