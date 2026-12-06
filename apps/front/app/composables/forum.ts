import { FORUM_ERROR_CODES } from "@sarpbc/types";
import type {
  ForumPost,
  ForumPostCreationStatus,
  ForumPostListItem,
  ForumTopic,
  PostPreview,
} from "@sarpbc/types";
import type { CreateForumPostResult } from "~/types/forum";
import { createSharedServerLoad } from "~/utils/shared-server-load";

const fetchRecentForumActivities = async () => {
  const { recentPosts } = await apiFetch<{ recentPosts: PostPreview[] }>(`/forum/preview`);

  return recentPosts;
};

const sharedRecentForumActivities = createSharedServerLoad(fetchRecentForumActivities);

/** Rendered on every SSR page: the server shares one response across requests. */
export const getRecentForumActivities = async () =>
  import.meta.server ? await sharedRecentForumActivities() : await fetchRecentForumActivities();

export const getTopics = async () => {
  const { topics } = await apiFetch<{ topics: ForumTopic[] }>(`/forum/topics`);

  return topics;
};

export const getPosts = async () => {
  const { posts } = await apiFetch<{ posts: ForumPostListItem[] }>(`/posts`);

  return posts;
};

export const getPostById = async (id: string) => {
  const res = await nullOnNotFound(apiFetch<{ post: ForumPost }>(`/posts/${id}`));

  return res?.post ?? null;
};

export const getForumPostCreationStatus = async () => {
  try {
    return await apiFetch<ForumPostCreationStatus>("/posts/creation-status");
  } catch (error) {
    console.error("Error fetching forum post creation status:", error);

    return null;
  }
};

export const createForumPost = async (data: {
  id: string;
  title: string;
  content: string;
  topicId: string;
}) => {
  try {
    const post = await apiFetch<{ publicId: number; slug: string }>("/posts", {
      body: data,
      method: "POST",
    });

    return { ok: true, post } satisfies CreateForumPostResult;
  } catch (error) {
    return apiFailure(error, "creating forum post", {
      codes: { [FORUM_ERROR_CODES.POST_RATE_LIMITED]: "rate_limited" },
      statuses: { 409: "conflict" },
    });
  }
};
