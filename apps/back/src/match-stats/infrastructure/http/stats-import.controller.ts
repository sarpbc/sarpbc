import type { StatsImport as StatsImportResponse } from "@sarpbc/types";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { StatsImportService } from "../../application/stats-import.service";
import type { StatsImport } from "../../domain/stats-import";
import { RequestStatsImportDto } from "./dto/request-stats-import.dto";
import type { RequestStatsImportInput } from "./dto/request-stats-import.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const present = (statsImport: StatsImport) =>
  ({
    ...statsImport,
    createdAt: statsImport.createdAt.toISOString(),
    finishedAt: statsImport.finishedAt?.toISOString() ?? null,
    startedAt: statsImport.startedAt?.toISOString() ?? null,
  }) satisfies StatsImportResponse;

@Controller("tournaments/:id/stats-imports")
@StaffOnly("tournaments.manage")
export class StatsImportController {
  constructor(private readonly service: StatsImportService) {}

  @Get()
  async list(@Param("id") tournamentId: string) {
    const imports = await this.service.recent(tournamentId);

    return { imports: imports.map(present) };
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async request(
    @Param("id") tournamentId: string,
    @Body({ schema: RequestStatsImportDto }) dto: RequestStatsImportInput,
  ) {
    return present(await this.service.request(tournamentId, dto.group));
  }
}
