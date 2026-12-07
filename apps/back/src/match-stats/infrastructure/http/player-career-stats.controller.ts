import type { PlayerCareerStats } from "@sarpbc/types";
import { Controller, Get, Header, Param, ParseUUIDPipe } from "@nestjs/common";
import { PlayerCareerStatsService } from "../../application/player-career-stats.service";

@Controller("player")
export class PlayerCareerStatsController {
  constructor(private readonly service: PlayerCareerStatsService) {}

  @Get(":id/stats")
  @Header("Cache-Control", "public, max-age=60")
  async stats(@Param("id", ParseUUIDPipe) id: string) {
    return (await this.service.forPlayer(id)) satisfies PlayerCareerStats;
  }
}
