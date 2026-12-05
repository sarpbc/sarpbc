import type { RiddlePlayer, RiddlePlayers } from "./ports";

export class InMemoryRiddlePlayers implements RiddlePlayers {
  private readonly players: RiddlePlayer[];

  constructor(players: { id: string; name: string }[]) {
    this.players = players.map((player) => ({
      imageUrl: null,
      nationality: null,
      slug: player.name.toLowerCase(),
      team: null,
      ...player,
    }));
  }

  async getRandomPlayer() {
    return this.players[0] ?? null;
  }

  async find(options: { name: string }) {
    return this.players.filter((player) =>
      player.name.toUpperCase().includes(options.name.toUpperCase()),
    );
  }

  async findById(id: string) {
    return this.players.find((player) => player.id === id) ?? null;
  }
}
