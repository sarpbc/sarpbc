import type { StatsRoster } from "@sarpbc/types";
import type { MatchScope, PlayerLink, PlayerLinkStore } from "./ports";

export class InMemoryPlayerLinks implements PlayerLinkStore {
  readonly linked: PlayerLink[] = [];
  readonly linkedInMatch: { link: PlayerLink; scope: MatchScope }[] = [];
  constructor(
    private readonly rosterList: StatsRoster[],
    private readonly repointed: number,
  ) {}

  async accounts() {
    return [];
  }

  async rosters() {
    return this.rosterList;
  }

  async onTournamentRoster(_tournamentId: string, playerId: string) {
    return this.rosterList.some(({ players }) => players.some(({ id }) => id === playerId));
  }

  async link(link: PlayerLink) {
    this.linked.push(link);

    return this.repointed;
  }

  async linkInMatch(_tournamentId: string, link: PlayerLink, scope: MatchScope) {
    this.linkedInMatch.push({ link, scope });

    return this.repointed;
  }
}
