import { isNonEmptyString } from "@sarpbc/utils";
import { FORUM_ERROR_CODES } from "@sarpbc/types";
import type { PaginatedReplies, Reply, ReplyReportReason, ReplyTargetType } from "@sarpbc/types";
import type { CreateCommentResult, ReportCommentResult } from "~/types/discussion";

const MAX_REFETCH_LIMIT = 100;

const TARGET_FIELD = {
  forumPost: "postId",
  match: "matchId",
  newsArticle: "newsArticleId",
} as const satisfies Record<ReplyTargetType, string>;

export const getCommentsByTarget = async (
  targetType: ReplyTargetType,
  targetId: string,
  page: number,
  limit?: number,
) => {
  try {
    return await apiFetch<PaginatedReplies>("/replies", {
      query: { limit, page, targetId, targetType },
    });
  } catch (error) {
    console.error("Error fetching comments:", error);
    throw error;
  }
};

export const refetchLimitForLoadedPages = (loadedPages: number, pageSize: number) =>
  Math.min(loadedPages * pageSize, MAX_REFETCH_LIMIT);

export const createComment = async (data: {
  content: string;
  targetType: ReplyTargetType;
  targetId: string;
  replyToId?: string;
}) => {
  try {
    const res = await apiFetch<{ reply: Reply }>("/replies", {
      body: {
        content: data.content,
        [TARGET_FIELD[data.targetType]]: data.targetId,
        replyToId: isNonEmptyString(data.replyToId) ? data.replyToId : undefined,
      },
      method: "POST",
    });

    return { comment: res.reply, ok: true } satisfies CreateCommentResult;
  } catch (error) {
    return apiFailure(error, "creating comment", {
      codes: { [FORUM_ERROR_CODES.REPLY_RATE_LIMITED]: "rate_limited" },
    });
  }
};

export const hideComment = async (commentId: string) => {
  try {
    await apiFetch(`/replies/${commentId}/hide`, { body: {}, method: "PATCH" });

    return true;
  } catch (error) {
    console.error("Error hiding comment:", error);

    return false;
  }
};

export const deleteComment = async (commentId: string) => {
  try {
    await apiFetch(`/replies/${commentId}`, { method: "DELETE" });

    return true;
  } catch (error) {
    console.error("Error deleting comment:", error);

    return false;
  }
};

export const reportComment = async (commentId: string, reason: ReplyReportReason) => {
  try {
    await apiFetch(`/replies/${commentId}/report`, { body: { reason }, method: "POST" });

    return { ok: true } satisfies ReportCommentResult;
  } catch (error) {
    return apiFailure(error, "reporting comment", {
      codes: { [FORUM_ERROR_CODES.REPLY_ALREADY_REPORTED]: "already_reported" },
    });
  }
};
