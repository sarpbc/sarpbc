import type { StatsPlayerAccounts } from "@sarpbc/types";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { requireTournament } from "./game-record";
import type { MatchScope, PlayerLink, PlayerLinkStore, StatsCandidates } from "./ports";

export class StatsPlayerLinkService {
  constructor(
    private readonly candidates: StatsCandidates,
    private readonly links: PlayerLinkStore,
  ) {}

  async accounts(tournamentId: string) {
    await requireTournament(this.candidates, tournamentId);

    const [players, rosters] = await Promise.all([
      this.links.accounts(tournamentId),
      this.links.rosters(tournamentId),
    ]);

    return { players, rosters } satisfies StatsPlayerAccounts;
  }

  /** Without a scope, links the account everywhere; with one, only its rows in that match or game. */
  async link(tournamentId: string, link: PlayerLink, scope?: MatchScope) {
    await requireTournament(this.candidates, tournamentId);

    if (!(await this.links.onTournamentRoster(tournamentId, link.playerId))) {
      throw new InvalidInputError({
        code: "player_not_on_tournament_roster",
        message: "Choose a player from a roster of this tournament.",
      });
    }

    if (scope === undefined) {
      return await this.links.link(link);
    }

    const repointed = await this.links.linkInMatch(tournamentId, link, scope);

    if (repointed === 0) {
      throw new InvalidInputError({
        code: "account_not_in_match",
        message:
          "This account played no game of that match in this tournament. Check the match and game number.",
      });
    }

    return repointed;
  }
}
