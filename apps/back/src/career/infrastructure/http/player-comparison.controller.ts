import { Controller, Get, Query } from "@nestjs/common";
import { PlayerComparisonService } from "../../application/player-comparison.service";
import { mapComparison } from "./player-comparison.mapper";
import type { PlayerComparison } from "@sarpbc/types";
import { ComparePlayersQueryDto } from "./dto/compare-players-query.dto";
import type { ComparePlayersQueryInput } from "./dto/compare-players-query.dto";

@Controller("player")
export class PlayerComparisonController {
  constructor(private readonly comparisons: PlayerComparisonService) {}

  @Get("compare")
  async compare(@Query({ schema: ComparePlayersQueryDto }) query: ComparePlayersQueryInput) {
    return {
      comparison: mapComparison(
        await this.comparisons.compare(query.a, query.b, query.era ?? null),
      ),
    } satisfies { comparison: PlayerComparison };
  }
}
