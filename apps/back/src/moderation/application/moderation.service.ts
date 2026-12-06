import type { ModerationReplies } from "./ports";
import { resolveReplyTargetLink } from "../../reply/domain/reply";

export class ModerationService {
  constructor(private readonly replies: ModerationReplies) {}

  async listRecentReplies(limit: number) {
    const rows = await this.replies.recentForModeration(limit);

    return rows.flatMap(({ reply, reportCount }) => {
      const target = resolveReplyTargetLink(reply);

      return target
        ? [
            {
              author: { id: reply.author.id, userName: reply.author.userName },
              content: reply.content,
              createdAt: reply.createdAt,
              hiddenAt: reply.hiddenAt,
              id: reply.id,
              reportCount,
              ...target,
            },
          ]
        : [];
    });
  }
}
