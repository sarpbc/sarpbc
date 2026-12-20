import { isNonEmptyString } from "@sarpbc/utils";
import type { TweetEmbed } from "@sarpbc/utils";
import type { NewsArticleAdmin, NewsType, PaginatedNewsArticles } from "@sarpbc/types";

export const createNewsArticle = async (body: {
  title: string;
  content: string;
  slug?: string;
  imageUrl?: string;
  titleFr?: string | null;
  contentFr?: string | null;
  type?: NewsType;
}) => await apiFetch<NewsArticleAdmin>("/news", { body, method: "POST" });

export const captureNewsTweet = async (url: string) =>
  await apiFetch<TweetEmbed>("/news/embed/tweet", { body: { url }, method: "POST" });

export const getNewsArticlesAdmin = async (query: {
  limit: number;
  offset: number;
  search?: string;
  status?: "draft" | "published" | null;
  type?: NewsType | null;
}) =>
  await apiFetch<PaginatedNewsArticles>("/news/admin", {
    query: {
      limit: query.limit,
      page: Math.floor(query.offset / query.limit),
      search: isNonEmptyString(query.search) ? query.search : undefined,
      status: query.status ?? undefined,
      type: query.type ?? undefined,
    },
  });

export const getNewsArticleAdmin = async (slug: string) =>
  await apiFetch<NewsArticleAdmin>(`/news/admin/${slug}`);

export const editNewsArticle = async (
  slug: string,
  body: {
    title?: string;
    content?: string;
    slug?: string;
    imageUrl?: string | null;
    titleFr?: string | null;
    contentFr?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    seoTitleFr?: string | null;
    seoDescriptionFr?: string | null;
    type?: NewsType;
  },
) => await apiFetch<NewsArticleAdmin>(`/news/${slug}`, { body, method: "PATCH" });

export const publishNewsArticle = async (slug: string) => {
  await apiFetch(`/news/${slug}/publish`, { body: {}, method: "PATCH" });
};

export const unpublishNewsArticle = async (slug: string) => {
  await apiFetch(`/news/${slug}/unpublish`, { body: {}, method: "PATCH" });
};

export const deleteNewsArticle = async (slug: string) => {
  await apiFetch(`/news/${slug}`, { method: "DELETE" });
};
