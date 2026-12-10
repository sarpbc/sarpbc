import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { FastifyReply } from "fastify";
import { ReplayAnalysisService } from "../../application/replay-analysis.service";
import { ReplayAnalysisFailureDto, ReplayAnalysisResultDto } from "./dto/replay-analysis.dto";
import type {
  ReplayAnalysisFailureInput,
  ReplayAnalysisResultInput,
} from "./dto/replay-analysis.dto";
import { ReplayWorkerGuard } from "./replay-worker.guard";

@Controller("replay-analysis")
@SkipThrottle()
@UseGuards(ReplayWorkerGuard)
export class ReplayWorkerController {
  constructor(private readonly service: ReplayAnalysisService) {}

  @Post("claim")
  @HttpCode(HttpStatus.OK)
  async claim(@Res({ passthrough: true }) reply: FastifyReply) {
    const claim = await this.service.claim();

    if (!claim) {
      reply.status(HttpStatus.NO_CONTENT);

      return null;
    }

    return { ...claim, leaseExpiresAt: claim.leaseExpiresAt.toISOString() };
  }

  @Post("jobs/:id/result")
  @HttpCode(HttpStatus.NO_CONTENT)
  async result(
    @Param("id", ParseUUIDPipe) jobId: string,
    @Body({ schema: ReplayAnalysisResultDto }) { leaseId, ...result }: ReplayAnalysisResultInput,
  ) {
    await this.service.complete(jobId, leaseId, result);
  }

  @Post("jobs/:id/failure")
  @HttpCode(HttpStatus.NO_CONTENT)
  async failure(
    @Param("id", ParseUUIDPipe) jobId: string,
    @Body({ schema: ReplayAnalysisFailureDto }) dto: ReplayAnalysisFailureInput,
  ) {
    await this.service.fail(jobId, dto.leaseId, dto.error, dto.retryable);
  }
}
