import type { PlayerCareerStats, PlayerHeatmap } from "@sarpbc/types";
import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { HeatmapService } from "../../application/heatmap.service";
import { CachedPlayerCareerStatsRead } from "../cache/cached-player-career-stats.read";
import { PlayerHeatmapQueryDto } from "./dto/player-heatmap-query.dto";
import type { PlayerHeatmapQueryInput } from "./dto/player-heatmap-query.dto";
import { StatsFilterDto } from "./dto/stats-filter.dto";
import type { StatsFilterInput } from "./dto/stats-filter.dto";

@Controller("player")
export class PlayerCareerStatsController {
  constructor(
    private readonly career: CachedPlayerCareerStatsRead,
    private readonly heatmaps: HeatmapService,
  ) {}

  @Get(":id/stats")
  @Header("Cache-Control", "public, max-age=60")
  async stats(
    @Param("id", ParseUUIDPipe) id: string,
    @Query({ schema: StatsFilterDto }) filter: StatsFilterInput,
  ) {
    return (await this.career.forPlayer(id, filter)) satisfies PlayerCareerStats;
  }

  @Get(":id/heatmap")
  @Header("Cache-Control", "public, max-age=60")
  async heatmap(
    @Param("id", ParseUUIDPipe) id: string,
    @Query({ schema: PlayerHeatmapQueryDto }) request: PlayerHeatmapQueryInput,
  ) {
    return (await this.heatmaps.forPlayer(id, request)) satisfies PlayerHeatmap;
  }
}
