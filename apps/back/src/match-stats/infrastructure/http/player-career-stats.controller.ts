import type { PlayerCareerStats } from "@sarpbc/types";
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { PlayerCareerStatsService } from "../../application/player-career-stats.service";
import { StatsFilterDto } from "./dto/stats-filter.dto";
import type { StatsFilterInput } from "./dto/stats-filter.dto";

@Controller("player")
export class PlayerCareerStatsController {
  constructor(private readonly service: PlayerCareerStatsService) {}

  @Get(":id/stats")
  @Header("Cache-Control", "public, max-age=60")
  async stats(
    @Param("id", ParseUUIDPipe) id: string,
    @Query({ schema: StatsFilterDto }) filter: StatsFilterInput,
  ) {
    return (await this.service.forPlayer(id, filter)) satisfies PlayerCareerStats;
  }
}
