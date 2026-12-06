import type { NewsArticle, NewsWeek, PaginatedNewsArticles } from "~/types/news";

export const getNewsArticles = async (limit: number, locale: string) =>
  await apiFetch<PaginatedNewsArticles>(`/news`, { query: { limit, locale, page: 0 } });

export const getNewsWeek = async (week: string, locale: string) =>
  await apiFetch<NewsWeek>(`/news/weeks/${week}`, { query: { locale } });

export const getNewsArticle = async (slug: string, locale: string) =>
  await apiFetch<NewsArticle>(`/news/${slug}`, { query: { locale } });
