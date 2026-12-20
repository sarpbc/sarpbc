import type { EventReplayAnalysis } from "@sarpbc/types";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { ReplayAnalysisService } from "../../application/replay-analysis.service";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";
import { QueueReplayAnalysisDto } from "./dto/replay-analysis.dto";
import type { QueueReplayAnalysisInput } from "./dto/replay-analysis.dto";

@Controller("events/:id/replay-analysis")
@StaffOnly("tournaments.manage")
export class ReplayAnalysisController {
  constructor(private readonly service: ReplayAnalysisService) {}

  @Get()
  async progress(@Param("id") eventId: string) {
    return (await this.service.progress(eventId)) satisfies EventReplayAnalysis;
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async queue(
    @Param("id") eventId: string,
    @Body({ schema: QueueReplayAnalysisDto }) dto: QueueReplayAnalysisInput,
  ) {
    return (await this.service.queue(eventId, dto.reanalyse)) satisfies EventReplayAnalysis;
  }
}
