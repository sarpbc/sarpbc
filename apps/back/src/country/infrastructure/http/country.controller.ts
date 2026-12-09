import type { CountryDetail, CountrySummary } from "@sarpbc/types";
import { Controller, Get, Header, Param, Query } from "@nestjs/common";
import { OffsetPaginationQueryDto } from "../../../common/infrastructure/http/dto/offset-pagination-query.dto";
import type { OffsetPaginationQueryInput } from "../../../common/infrastructure/http/dto/offset-pagination-query.dto";
import { mapPlayer, mapTeamSummary } from "../../../roster/infrastructure/http/player.mapper";
import { mapMatchListItem } from "../../../tournament/infrastructure/http/match-list.mapper";
import { CountryService } from "../../application/country.service";

@Controller("countries")
export class CountryController {
  constructor(private readonly countries: CountryService) {}

  @Get()
  @Header("Cache-Control", "public, max-age=60")
  async list() {
    const countries = await this.countries.list();

    return {
      countries: countries.map(({ code, players, titles }) => ({
        code,
        playerCount: players,
        titleCount: titles,
      })),
    } satisfies { countries: CountrySummary[] };
  }

  @Get(":code")
  @Header("Cache-Control", "public, max-age=60")
  async find(
    @Param("code") code: string,
    @Query({ schema: OffsetPaginationQueryDto }) page: OffsetPaginationQueryInput,
  ) {
    const country = await this.countries.detail(code, page);

    return {
      country: {
        code: country.code,
        matchTotal: country.matchTotal,
        matches: country.matches.map(mapMatchListItem),
        players: country.players.map((player) => mapPlayer(player)),
        teams: country.teams.map(mapTeamSummary),
      },
    } satisfies { country: CountryDetail };
  }
}
