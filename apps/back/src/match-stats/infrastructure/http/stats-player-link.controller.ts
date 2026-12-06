import type { StatsPlayerAccounts, StatsPlayerLinkResult } from "@sarpbc/types";
import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { StatsPlayerLinkService } from "../../application/stats-player-link.service";
import { LinkStatsPlayerDto } from "./dto/link-stats-player.dto";
import type { LinkStatsPlayerInput } from "./dto/link-stats-player.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("tournaments/:id/stats-players")
@StaffOnly("tournaments.manage")
export class StatsPlayerLinkController {
  constructor(private readonly service: StatsPlayerLinkService) {}

  @Get()
  async accounts(@Param("id") tournamentId: string) {
    return (await this.service.accounts(tournamentId)) satisfies StatsPlayerAccounts;
  }

  @Put("link")
  async link(
    @Param("id") tournamentId: string,
    @Body({ schema: LinkStatsPlayerDto }) dto: LinkStatsPlayerInput,
  ) {
    const linkedRows = await this.service.link(tournamentId, dto);

    return { link: dto, linkedRows } satisfies StatsPlayerLinkResult;
  }
}
