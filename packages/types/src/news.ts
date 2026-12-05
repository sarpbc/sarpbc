export type NewsType = "short" | "article";

export interface NewsArticleAdmin {
  id: string;
  author: string;
  title: string;
  slug: string;
  content: string;
  createdAt: string;
  isDraft: boolean;
  publishedAt: string | null;
  imageUrl: string | null;
  type: NewsType;
  titleFr: string | null;
  contentFr: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoTitleFr: string | null;
  seoDescriptionFr: string | null;
  hasFrench: boolean;
}

export interface PaginatedNewsArticles {
  data: NewsArticleAdmin[];
  total: number;
  page: number;
  limit: number;
}

export const NEWS_NOTE_LOCALES = ["en", "fr"] as const;

export type NewsNoteLocale = (typeof NEWS_NOTE_LOCALES)[number];

export interface NewsNote {
  id: string;
  locale: NewsNoteLocale;
  quote: string;
  body: string;
  author: { id: string; userName: string };
  createdAt: string;
  resolvedAt: string | null;
}

export interface NewsNoteInput {
  locale: NewsNoteLocale;
  quote: string;
  body: string;
}
