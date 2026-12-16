import type { Ranking } from "@sarpbc/types";
import { Controller, Get, Header } from "@nestjs/common";
import { RankingService } from "../../application/ranking.service";

@Controller("ranking")
export class RankingController {
  constructor(private readonly rankings: RankingService) {}

  @Get()
  @Header("Cache-Control", "public, max-age=300")
  async current() {
    return (await this.rankings.ranking()) satisfies Ranking;
  }
}
