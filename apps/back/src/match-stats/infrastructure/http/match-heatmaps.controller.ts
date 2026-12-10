import type { MatchHeatmaps } from "@sarpbc/types";
import { Controller, Get, Header, Param, ParseUUIDPipe } from "@nestjs/common";
import { HeatmapService } from "../../application/heatmap.service";

@Controller("matches")
export class MatchHeatmapsController {
  constructor(private readonly service: HeatmapService) {}

  @Get(":id/heatmaps")
  @Header("Cache-Control", "public, max-age=60")
  async heatmaps(@Param("id", ParseUUIDPipe) id: string) {
    return (await this.service.forMatch(id)) satisfies MatchHeatmaps;
  }
}
