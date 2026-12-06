import type { RosterProposal as RosterProposalResponse } from "@sarpbc/types";
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import { ROSTER_PROPOSAL_PERMISSIONS } from "@sarpbc/utils";
import { CurrentUserId } from "../../../user/infrastructure/http/decorator/current-user.decorator";
import { RosterProposalService } from "../../application/roster-proposal.service";
import type { RosterProposal } from "../../domain/roster-proposal";
import { ListRosterProposalsQueryDto } from "./dto/list-roster-proposals-query.dto";
import type { ListRosterProposalsQueryInput } from "./dto/list-roster-proposals-query.dto";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const mapProposal = (proposal: RosterProposal) =>
  ({
    change: proposal.change,
    createdAt: proposal.createdAt.toISOString(),
    entityId: proposal.entityId,
    id: proposal.id,
    proposedById: proposal.proposedById,
    reviewedAt: proposal.reviewedAt?.toISOString() ?? null,
    reviewedById: proposal.reviewedById,
    sourceUrl: proposal.sourceUrl,
    status: proposal.status,
  }) satisfies RosterProposalResponse;

@Controller("roster-proposals")
@StaffOnly(...ROSTER_PROPOSAL_PERMISSIONS)
export class RosterProposalController {
  constructor(private readonly proposals: RosterProposalService) {}

  @Get()
  async list(@Query({ schema: ListRosterProposalsQueryDto }) query: ListRosterProposalsQueryInput) {
    const { proposals, names } = await this.proposals.list(query.status);

    return { names, proposals: proposals.map(mapProposal) };
  }

  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  async approve(@Param("id", ParseUUIDPipe) id: string, @CurrentUserId() userId: string) {
    return { proposal: mapProposal(await this.proposals.approve(id, userId)) };
  }

  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  async reject(@Param("id", ParseUUIDPipe) id: string, @CurrentUserId() userId: string) {
    return { proposal: mapProposal(await this.proposals.reject(id, userId)) };
  }
}
