import { vi } from "vitest";
import { isRedistributable } from "../src/common/domain/data-source";
import type { CountrySources } from "../src/country/application/country.service";
import { Player } from "../src/roster/domain/player";
import { Team } from "../src/roster/domain/team";
import type { Match } from "../src/tournament/domain/match";
import { careerMatch, kc } from "./career.fixture";

export const vitality = Object.assign(new Team(), {
  id: "vitality",
  name: "Team Vitality",
  slug: "team-vitality",
});

const countryPlayer = (id: string, name: string, team: Team | null) =>
  Object.assign(new Player(), { id, name, nationality: "fr", slug: id, team });

export const alpha54 = countryPlayer("alpha54", "Alpha54", vitality);
export const zen = countryPlayer("zen", "zen", vitality);
export const vatira = countryPlayer("vatira", "Vatira", kc);
export const exotiik = countryPlayer("exotiik", "ExoTiiK", null);
const french = [alpha54, exotiik, vatira, zen];

const countryMatches: Match[] = [
  careerMatch({ id: "final", sides: [[zen], [vatira]], winner: 0 }),
  careerMatch({ id: "startgg-match", sides: [[zen], [vatira]], source: "startgg", winner: 0 }),
  careerMatch({
    id: "startgg-stage",
    sides: [[vatira], [zen]],
    tournamentSource: "startgg",
    winner: 1,
  }),
];

const redistributable = (match: Match) =>
  isRedistributable(match.source) && isRedistributable(match.tournament.source);

export const countrySources = () => {
  const matches: CountrySources["matches"] = {
    list: async (kind, options) => {
      const rows = countryMatches.filter(
        (match) =>
          kind === "results" && (options?.redistributableOnly !== true || redistributable(match)),
      );

      return [rows, rows.length];
    },
  };

  const players: CountrySources["players"] = {
    findByNationality: async (code: string) => (code === "FR" ? french : []),
    nationalities: async () => [
      { code: "FR", players: 4 },
      { code: "US", players: 1 },
    ],
  };

  const titles: CountrySources["titles"] = {
    countryTitles: async () => new Map([["FR", 3]]),
  };

  const list = vi.spyOn(matches, "list");
  const sources: CountrySources = { matches, players, titles };

  return { list, sources };
};
