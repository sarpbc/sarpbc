import { forumPostPath, forumPostSlug, matchPath, newsPath } from "@sarpbc/utils";
import { FORUM_ERROR_CODES, REPLY_TARGET_TYPES } from "@sarpbc/types";
import type { ReplyTargetType } from "@sarpbc/types";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";

export const REPLY_CREATION_COOLDOWN_MS = 60 * 1000;
export const REPLY_CONTENT_MAX_LENGTH = 2048;

export interface ReplyTarget {
  kind: ReplyTargetType;
  id: string;
}

export interface ReplyTargetFields {
  post: { id: string; publicId: number; title: string } | null;
  newsArticle: { id: string; title: string; slug: string } | null;
  match: { id: string; publicId: number; name: string; slug: string } | null;
}

export interface ReplyTargetLink {
  targetType: ReplyTargetType;
  targetId: string;
  targetLabel: string;
  targetPath: string;
}

export const REPLY_TARGETS = {
  forumPost: { field: "post", inputKey: "postId", label: "Forum post", sortOrder: "asc" },
  match: { field: "match", inputKey: "matchId", label: "Match", sortOrder: "desc" },
  newsArticle: {
    field: "newsArticle",
    inputKey: "newsArticleId",
    label: "News article",
    sortOrder: "desc",
  },
} as const satisfies Record<
  ReplyTargetType,
  {
    field: keyof ReplyTargetFields;
    inputKey: "postId" | "newsArticleId" | "matchId";
    label: string;
    sortOrder: "asc" | "desc";
  }
>;

export const replyAlreadyReported = () =>
  new ConflictError({
    code: FORUM_ERROR_CODES.REPLY_ALREADY_REPORTED,
    message: "You already reported this comment.",
  });

export const replyStillReferenced = () =>
  new ConflictError(
    "This comment could not be deleted because it is still referenced. Hide it instead.",
  );

export const replyTarget = (input: {
  postId?: string;
  newsArticleId?: string;
  matchId?: string;
}) => {
  const targets = REPLY_TARGET_TYPES.flatMap((kind) => {
    const id = input[REPLY_TARGETS[kind].inputKey];

    return id !== undefined && id !== "" ? [{ id, kind }] : [];
  });

  if (targets.length !== 1) {
    throw new InvalidInputError("Provide exactly one of postId, newsArticleId, or matchId.");
  }

  return targets[0];
};

export const sameReplyTarget = (
  child: Record<keyof ReplyTargetFields, { id: string } | null>,
  parent: Record<keyof ReplyTargetFields, { id: string } | null>,
) =>
  REPLY_TARGET_TYPES.some((kind) => {
    const { field } = REPLY_TARGETS[kind];
    const id = child[field]?.id;

    return Boolean(id) && parent[field]?.id === id;
  });

const link = (
  targetType: ReplyTargetType,
  targetId: string,
  targetLabel: string,
  targetPath: string,
) => ({ targetId, targetLabel, targetPath, targetType }) satisfies ReplyTargetLink;

export const resolveReplyTargetLink = ({ post, newsArticle, match }: ReplyTargetFields) => {
  if (post) {
    return link(
      "forumPost",
      post.id,
      post.title,
      forumPostPath(post.publicId, forumPostSlug(post.title)),
    );
  }

  if (newsArticle) {
    return link("newsArticle", newsArticle.id, newsArticle.title, newsPath(newsArticle.slug));
  }

  return match && link("match", match.id, match.name, matchPath(match.publicId, match.slug));
};
