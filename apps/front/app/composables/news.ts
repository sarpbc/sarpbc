import type { NewsMentionKind } from "@sarpbc/utils";
import type {
  NewsArticle,
  NewsArticleListItem,
  NewsWeek,
  PaginatedNewsArticles,
} from "~/types/news";

export const getNewsArticles = async (limit: number, locale: string, page = 0) =>
  await apiFetch<PaginatedNewsArticles>(`/news`, { query: { limit, locale, page } });

export const getNewsMentioning = async (
  mention: Partial<Record<NewsMentionKind, string>>,
  limit: number,
  locale: string,
) => await apiFetch<PaginatedNewsArticles>(`/news`, { query: { ...mention, limit, locale } });

export const getRelatedNews = async (slug: string, locale: string) =>
  await apiFetch<{ data: NewsArticleListItem[] }>(`/news/${encodeURIComponent(slug)}/related`, {
    query: { locale },
  });

export const getNewsWeek = async (week: string, locale: string) =>
  await apiFetch<NewsWeek>(`/news/weeks/${week}`, { query: { locale } });

export const getNewsArticle = async (slug: string, locale: string) =>
  await apiFetch<NewsArticle>(`/news/${slug}`, { query: { locale } });
