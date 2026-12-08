import type { NewsType } from "@sarpbc/types";

export interface NewsArticleListItem {
  id: string;
  slug: string;
  title: string;
  publishedAt: string;
  imageUrl: string | null;
  type: NewsType;
  /** Plain-text teaser from list endpoints; omitted on full article payloads. */
  excerpt?: string;
  commentCount?: number;
}

export type NewsArticle = NewsArticleListItem & {
  author: string;
  content: string;
  isDraft: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
};

export interface PaginatedNewsArticles {
  data: NewsArticleListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface NewsWeek {
  week: string;
  start: string;
  end: string;
  items: NewsArticle[];
}
