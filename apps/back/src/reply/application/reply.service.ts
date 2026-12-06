import { FORUM_ERROR_CODES } from "@sarpbc/types";
import type { PaginatedReplies, Reply, ReplyReportReason, ReplyTargetType } from "@sarpbc/types";
import { mapSequentially } from "../../common/application/sequentially";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { sanitizePlainText } from "../../common/domain/html";
import {
  REPLY_CREATION_COOLDOWN_MS,
  REPLY_TARGETS,
  replyAlreadyReported,
  replyTarget,
  sameReplyTarget,
} from "../domain/reply";
import type { ReplyRecord, CreateReplyInput } from "./models";
import type { ReplyQueries, ReplyTransaction, ReplyWriteScope, ReplyReportRecord } from "./ports";

const toReplyDto = (reply: ReplyRecord, nested: Reply[]) =>
  ({
    author: {
      id: reply.author.id,
      userName: reply.author.userName,
    },
    content: reply.content,
    createdAt: reply.createdAt.toISOString(),
    id: reply.id,
    replies: nested,
  }) satisfies Reply;

const toThreadedDtos = (replies: ReplyRecord[]) => {
  const dtos = replies.map((reply) => ({ dto: toReplyDto(reply, []), reply }));
  const byId = new Map(dtos.map(({ reply, dto }) => [reply.id, dto]));
  const roots: Reply[] = [];

  for (const { reply, dto } of dtos) {
    if (reply.replyTo) {
      byId.get(reply.replyTo.id)?.replies.push(dto);
    } else {
      roots.push(dto);
    }
  }

  return roots satisfies Reply[];
};

export class ReplyService {
  constructor(
    private readonly replyRepository: ReplyQueries,
    private readonly transaction: ReplyTransaction,
    private readonly now: () => Date = () => new Date(),
    private readonly id: () => string = () => crypto.randomUUID(),
  ) {}

  async findByTargetPaginated(
    targetType: ReplyTargetType,
    targetId: string,
    page: number,
    limit: number,
  ) {
    const [total, roots] = await Promise.all([
      this.replyRepository.countRootsByTarget(targetType, targetId),
      this.replyRepository.findByTarget(targetType, targetId, {
        limit,
        offset: page * limit,
        rootsOnly: true,
      }),
    ]);

    const descendants = await this.replyRepository.findDescendantsForRoots(
      targetType,
      targetId,
      roots.map((reply) => reply.id),
    );

    return {
      limit,
      page,
      replies: toThreadedDtos([...roots, ...descendants]),
      total,
    } satisfies PaginatedReplies;
  }

  async recentForModeration(limit: number) {
    return await this.replyRepository.findRecentForModeration(limit);
  }

  async countByTargetIds(targetType: ReplyTargetType, targetIds: string[]) {
    return await this.replyRepository.countByTargetIds(targetType, targetIds);
  }

  async create(userId: string, createReplyDto: CreateReplyInput) {
    return (await this.transaction.run(async (scope) => {
      const target = replyTarget(createReplyDto);
      const cooldownStart = new Date(this.now().getTime() - REPLY_CREATION_COOLDOWN_MS);
      const latestReply = await scope.replies.findLatestByUser(userId);

      if (latestReply && latestReply.createdAt >= cooldownStart) {
        throw new InvalidInputError({
          code: FORUM_ERROR_CODES.REPLY_RATE_LIMITED,
          message: "You can only create one reply per minute. Wait and try again.",
        });
      }

      const user = await scope.users.findById(userId);

      if (!user) {
        throw new NotFoundError("User not found. Sign in again and try posting.");
      }

      const content = sanitizePlainText(createReplyDto.content.trim());

      if (!content) {
        throw new InvalidInputError("Comment cannot be empty. Write something before posting.");
      }

      const targetFields = await scope.targets.find(target);

      if (!targetFields) {
        throw new NotFoundError(
          `${REPLY_TARGETS[target.kind].label} not found. Refresh the page and try again.`,
        );
      }

      const parentId = createReplyDto.replyToId ?? "";
      const replyTo = parentId === "" ? null : await scope.replies.findById(parentId);

      if (parentId !== "" && (!replyTo || replyTo.hiddenAt)) {
        throw new NotFoundError("Parent comment not found. Refresh and try again.");
      }

      if (replyTo && !sameReplyTarget(targetFields, replyTo)) {
        throw new InvalidInputError(
          "Parent comment belongs to a different page. Refresh and try again.",
        );
      }

      const newReply: ReplyRecord = {
        author: user,
        content,
        createdAt: this.now(),
        hiddenAt: null,
        id: this.id(),
        ...targetFields,
        replyTo,
      };

      await scope.replies.save(newReply);

      if (replyTo && replyTo.author.id !== userId) {
        await scope.notifications.createForDirectReply(replyTo.author.id, newReply.id);
      }

      return toReplyDto(newReply, []);
    })) satisfies Reply;
  }

  async hide(id: string) {
    await this.transaction.run(async (scope) => {
      const reply = await scope.replies.findById(id);

      if (!reply) {
        throw new NotFoundError("Comment not found. It may already be removed.");
      }

      if (reply.hiddenAt) {
        return;
      }

      reply.hiddenAt = this.now();
      await scope.replies.save(reply);
    });
  }

  async delete(id: string) {
    await this.transaction.run(async (scope) => {
      const reply = await scope.replies.findById(id);

      if (!reply) {
        throw new NotFoundError("Comment not found. It may already be removed.");
      }

      await this.deleteWithChildren(scope, reply);
    });
  }

  async report(userId: string, replyId: string, reason: ReplyReportReason) {
    return (await this.transaction.run(async (scope) => {
      const reply = await scope.replies.findById(replyId);

      if (!reply || reply.hiddenAt) {
        throw new NotFoundError("Comment not found. It may already be removed.");
      }

      if (reply.author.id === userId) {
        throw new InvalidInputError("You cannot report your own comment.");
      }

      if (await scope.reports.findByReplyAndReporter(replyId, userId)) {
        throw replyAlreadyReported();
      }

      const reporter = await scope.users.findById(userId);

      if (!reporter) {
        throw new NotFoundError("User not found. Sign in again and try reporting.");
      }

      const report: ReplyReportRecord = {
        createdAt: this.now(),
        id: this.id(),
        reason,
        reply,
        reporter,
      };

      await scope.reports.save(report);

      return {
        createdAt: report.createdAt,
        id: report.id,
        reason: report.reason,
      };
    })) satisfies { id: string; reason: ReplyReportReason; createdAt: Date };
  }

  async deleteAllForTarget(targetType: ReplyTargetType, targetId: string) {
    await this.transaction.run(async (scope) => {
      const replies = await scope.replies.findByTarget(targetType, targetId, {
        includeHidden: true,
      });

      await mapSequentially(
        replies.filter((reply) => !reply.replyTo),
        async (reply) => {
          await this.deleteWithChildren(scope, reply);
        },
      );
    });
  }

  private async deleteWithChildren(scope: ReplyWriteScope, reply: ReplyRecord) {
    await mapSequentially(await scope.replies.findChildren(reply.id), async (child) => {
      await this.deleteWithChildren(scope, child);
    });
    await scope.replies.delete(reply);
  }
}
