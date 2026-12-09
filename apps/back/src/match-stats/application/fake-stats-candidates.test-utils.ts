import type { CandidateMatch } from "../domain/replay-matching";
import type { StatsCandidates } from "./ports";

export class FakeStatsCandidates implements StatsCandidates {
  constructor(
    private readonly matchesOf: () => CandidateMatch[],
    private readonly tournamentIds: string[] = ["t1"],
    private readonly eventIds: string[] = ["e1"],
  ) {}

  async tournamentExists(tournamentId: string) {
    return this.tournamentIds.includes(tournamentId);
  }

  async matches() {
    return this.matchesOf();
  }

  async eventExists(eventId: string) {
    return this.eventIds.includes(eventId);
  }

  async eventMatches() {
    return this.matchesOf();
  }
}
