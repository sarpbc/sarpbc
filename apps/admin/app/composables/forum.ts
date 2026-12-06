import type { ForumPost, ForumPostListItem, PaginatedReplies } from "@sarpbc/types";
import { MAX_PAGE_SIZE } from "@sarpbc/utils";

export const getPosts = async () =>
  await unwrap(apiFetch<{ posts: ForumPostListItem[] }>("/posts"), "posts");

export const getPostById = async (id: string) =>
  await unwrap(apiFetch<{ post: ForumPost }>(`/posts/${id}`), "post");

const getRepliesPage = async (postId: string, page: number) =>
  await apiFetch<PaginatedReplies>("/replies", {
    query: { limit: MAX_PAGE_SIZE, page, targetId: postId, targetType: "forumPost" },
  });

export const getPostReplies = async (postId: string) => {
  const first = await getRepliesPage(postId, 0);
  const remainingPages = Math.max(Math.ceil(first.total / MAX_PAGE_SIZE) - 1, 0);

  const rest = await Promise.all(
    Array.from(
      { length: remainingPages },
      async (_, index) => await getRepliesPage(postId, index + 1),
    ),
  );

  return [first, ...rest].flatMap(({ replies }) => replies);
};

export const deleteForumPost = async (postId: string) => {
  await apiFetch(`/posts/${postId}`, { method: "DELETE" });
};

export const deleteForumReply = async (replyId: string) => {
  await apiFetch(`/replies/${replyId}`, { method: "DELETE" });
};

export const hideForumReply = async (replyId: string) => {
  await apiFetch(`/replies/${replyId}/hide`, { body: {}, method: "PATCH" });
};
