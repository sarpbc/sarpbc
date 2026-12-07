import type { PlayerCareerStats } from "@sarpbc/types";
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { PlayerCareerStatsService } from "../../application/player-career-stats.service";
import { PlayerCareerStatsQueryDto } from "./dto/player-career-stats-query.dto";
import type { PlayerCareerStatsQueryInput } from "./dto/player-career-stats-query.dto";

@Controller("player")
export class PlayerCareerStatsController {
  constructor(private readonly service: PlayerCareerStatsService) {}

  @Get(":id/stats")
  @Header("Cache-Control", "public, max-age=60")
  async stats(
    @Param("id", ParseUUIDPipe) id: string,
    @Query({ schema: PlayerCareerStatsQueryDto }) query: PlayerCareerStatsQueryInput,
  ) {
    return (await this.service.forPlayer(id, query.period)) satisfies PlayerCareerStats;
  }
}
