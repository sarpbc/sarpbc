import type { ModerationReply } from "@sarpbc/types";

export const MODERATION_REPLIES_LIMIT = 50;

export const getModerationReplies = async () =>
  await unwrap(
    apiFetch<{ replies: ModerationReply[] }>("/moderation/replies", {
      query: { limit: MODERATION_REPLIES_LIMIT },
    }),
    "replies",
  );
