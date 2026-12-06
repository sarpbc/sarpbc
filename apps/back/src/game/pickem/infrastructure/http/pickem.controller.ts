import { Controller, Get, Param, Post, Body, UseGuards, Request } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { PickemService } from "../../application/pickem.service";
import { AuthGuard } from "../../../../auth/infrastructure/http/auth.guard";
import { CurrentUserId } from "../../../../user/infrastructure/http/decorator/current-user.decorator";
import { PostHogService } from "../../../../infrastructure/telemetry/posthog.service";
import { captureRequestEvent } from "../../../../infrastructure/telemetry/capture-request-event";
import { MakePickDto } from "./dto/make-pick.dto";
import type { MakePickInput } from "./dto/make-pick.dto";
import { StaffOnly } from "../../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("pickem")
export class PickemController {
  constructor(
    private readonly pickemService: PickemService,
    private readonly posthog: PostHogService,
  ) {}

  @UseGuards(AuthGuard)
  @Get("tournament/:tournamentId/user/picks")
  async getUserPicksForTournament(
    @Param("tournamentId") tournamentId: string,
    @CurrentUserId() userId: string,
  ) {
    return { picks: await this.pickemService.getUserPicksForTournament(tournamentId, userId) };
  }

  @UseGuards(AuthGuard)
  @Post("match/:matchId/pick")
  async makePick(
    @Request() req: FastifyRequest,
    @CurrentUserId() userId: string,
    @Param("matchId") matchId: string,
    @Body({ schema: MakePickDto }) body: MakePickInput,
  ) {
    await this.pickemService.makePick(userId, matchId, body.pickedParticipantId);
    await captureRequestEvent(this.posthog, req.headers, "server_pickem_pick_submitted", {
      match_id: matchId,
    });

    return { success: true };
  }

  @StaffOnly("pickems.manage")
  @Post("matches/:matchId/validate")
  async validateMatch(@Param("matchId") matchId: string) {
    return await this.pickemService.validateMatchResult(matchId);
  }

  @Get("tournament/:tournamentId/leaderboard")
  async leaderboard(@Param("tournamentId") tournamentId: string) {
    return { leaderboard: await this.pickemService.leaderboard(tournamentId) };
  }

  @UseGuards(AuthGuard)
  @Get("tournament/:tournamentId/me")
  async personal(@Param("tournamentId") tournamentId: string, @CurrentUserId() userId: string) {
    return await this.pickemService.personalRanking(tournamentId, userId);
  }
}
