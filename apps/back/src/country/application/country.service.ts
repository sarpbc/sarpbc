import { countryCode } from "@sarpbc/utils";
import type { PlayerService } from "../../roster/application/player.service";
import type { Player } from "../../roster/domain/player";

import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { RecordBookService } from "../../records/application/record-book.service";
import type { MatchService } from "../../tournament/application/match/match.service";

export interface CountrySources {
  players: Pick<PlayerService, "nationalities" | "findByNationality">;
  matches: Pick<MatchService, "list">;
  titles: Pick<RecordBookService, "countryTitles">;
}

export interface CountryMatchPage {
  limit: number;
  offset: number;
}

const currentTeams = (players: Player[]) =>
  [
    ...new Map(players.flatMap(({ team }) => (team ? [[team.id, team] as const] : []))).values(),
  ].toSorted((a, b) => a.name.localeCompare(b.name, "en"));

export class CountryService {
  constructor(private readonly sources: CountrySources) {}

  async list() {
    const [countries, titles] = await Promise.all([
      this.sources.players.nationalities(),
      this.sources.titles.countryTitles(),
    ]);

    return countries.map((country) => ({ ...country, titles: titles.get(country.code) ?? 0 }));
  }

  async detail(rawCode: string, page: CountryMatchPage) {
    const code = countryCode(rawCode);

    const players =
      code === null || code === "" ? [] : await this.sources.players.findByNationality(code);

    if (code === null || players.length === 0) {
      throw new NotFoundError(`No player has the nationality "${rawCode}"`);
    }

    const [matches, matchTotal] = await this.sources.matches.list("results", {
      ...page,
      playerIds: players.map(({ id }) => id),
      redistributableOnly: true,
    });

    return { code, matchTotal, matches, players, teams: currentTeams(players) };
  }
}
