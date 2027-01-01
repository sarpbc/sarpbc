import type { Ranking } from "@sarpbc/types";
import { Controller, Get, Header, Query } from "@nestjs/common";
import { CachedRankingRead } from "../cache/cached-ranking.read";
import { RankingQueryDto } from "./dto/ranking.dto";
import type { RankingQuery } from "./dto/ranking.dto";

@Controller("ranking")
export class RankingController {
  constructor(private readonly rankings: CachedRankingRead) {}

  @Get()
  @Header("Cache-Control", "public, max-age=300")
  async current(@Query({ schema: RankingQueryDto }) { region }: RankingQuery) {
    return (await this.rankings.ranking(region ?? null)) satisfies Ranking;
  }
}
