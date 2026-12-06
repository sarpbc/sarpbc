import type { ModerationReply } from "@sarpbc/types";
import { Controller, Get, Query } from "@nestjs/common";
import { ListModerationRepliesQueryDto } from "./dto/list-moderation-replies-query.dto";
import type { ListModerationRepliesQueryInput } from "./dto/list-moderation-replies-query.dto";
import { ModerationService } from "../../application/moderation.service";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

@Controller("moderation")
@StaffOnly("forum.moderate")
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get("replies")
  async listReplies(
    @Query({ schema: ListModerationRepliesQueryDto }) query: ListModerationRepliesQueryInput,
  ) {
    const replies = await this.moderationService.listRecentReplies(query.limit);

    return {
      replies: replies.map((reply) => ({
        ...reply,
        createdAt: reply.createdAt.toISOString(),
        hiddenAt: reply.hiddenAt?.toISOString() ?? null,
      })),
    } satisfies { replies: ModerationReply[] };
  }
}
