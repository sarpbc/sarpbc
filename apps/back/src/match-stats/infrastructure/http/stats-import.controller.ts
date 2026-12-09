import type {
  EventStatsSync as EventStatsSyncResponse,
  StatsImport as StatsImportResponse,
} from "@sarpbc/types";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from "@nestjs/common";
import { StatsImportService } from "../../application/stats-import.service";
import type { EventStatsSync } from "../../application/stats-import.service";
import type { StatsImport } from "../../domain/stats-import";
import { SetStatsGroupDto } from "./dto/set-stats-group.dto";
import type { SetStatsGroupInput } from "./dto/set-stats-group.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const present = (statsImport: StatsImport) =>
  ({
    ...statsImport,
    createdAt: statsImport.createdAt.toISOString(),
    finishedAt: statsImport.finishedAt?.toISOString() ?? null,
    startedAt: statsImport.startedAt?.toISOString() ?? null,
  }) satisfies StatsImportResponse;

const presentSync = ({ groupId, imports }: EventStatsSync) =>
  ({ groupId, imports: imports.map(present) }) satisfies EventStatsSyncResponse;

@Controller("events/:id")
@StaffOnly("tournaments.manage")
export class StatsImportController {
  constructor(private readonly service: StatsImportService) {}

  @Get("stats-imports")
  async list(@Param("id") eventId: string) {
    return presentSync(await this.service.state(eventId));
  }

  @Post("stats-imports")
  @HttpCode(HttpStatus.ACCEPTED)
  async request(@Param("id") eventId: string) {
    return present(await this.service.request(eventId));
  }

  @Put("stats-group")
  async setGroup(
    @Param("id") eventId: string,
    @Body({ schema: SetStatsGroupDto }) dto: SetStatsGroupInput,
  ) {
    return presentSync(await this.service.setGroup(eventId, dto.group));
  }
}
