import type { CandidateMatch } from "../domain/replay-matching";
import type { StatsCandidates } from "./ports";

export class FakeStatsCandidates implements StatsCandidates {
  constructor(
    private readonly matchesOf: () => CandidateMatch[],
    private readonly tournamentIds: string[] = ["t1"],
  ) {}

  async tournamentExists(tournamentId: string) {
    return this.tournamentIds.includes(tournamentId);
  }

  async matches() {
    return this.matchesOf();
  }
}
