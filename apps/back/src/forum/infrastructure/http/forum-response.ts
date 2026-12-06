import type { PostPreview } from "@sarpbc/types";
import { forumPostSlug } from "@sarpbc/utils";
import type { PostActivity, PostRecord, TopicRecord } from "../../application/models";

const postResponse = (post: PostRecord) => ({
  author: { id: post.author.id, userName: post.author.userName },
  content: post.content,
  createdAt: post.createdAt,
  id: post.id,
  postType: post.postType,
  publicId: post.publicId,
  title: post.title,
  topic: { id: post.topic.id, title: post.topic.title },
  translations: post.translations.map((translation) => ({
    content: translation.content,
    createdAt: translation.createdAt,
    id: translation.id,
    locale: translation.locale,
    post: { id: translation.post.id },
    title: translation.title,
    updatedAt: translation.updatedAt,
  })),
  updatedAt: post.updatedAt,
});

export const postWithSlugResponse = (post: PostRecord) => ({
  ...postResponse(post),
  slug: forumPostSlug(post.title),
});

export const postActivityResponse = (activity: PostActivity) =>
  ({
    id: activity.id,
    lastActivity: activity.lastActivity.toISOString(),
    publicId: activity.publicId,
    replyCount: activity.replyCount,
    slug: forumPostSlug(activity.title),
    title: activity.title,
  }) satisfies PostPreview;

export const topicResponse = (topic: TopicRecord) => ({
  createdAt: topic.createdAt,
  description: topic.description,
  id: topic.id,
  posts: topic.posts.map(postResponse),
  title: topic.title,
  updatedAt: topic.updatedAt,
});
