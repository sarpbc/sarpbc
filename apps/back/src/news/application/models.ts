import type { NewsNoteLocale, NewsType } from "@sarpbc/types";
import type { NewsMention } from "@sarpbc/utils";

export interface NewsArticleRecord {
  id: string;
  slug: string;
  title: string;
  content: string;
  titleFr: string | null;
  contentFr: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoTitleFr: string | null;
  seoDescriptionFr: string | null;
  author: { id: string; userName: string };
  createdAt: Date;
  updatedAt: Date | null;
  isDraft: boolean;
  publishedAt: Date | null;
  imageUrl: string | null;
  type: NewsType;
}

export interface NewsPublishedFilters {
  type?: NewsType;
  mention?: NewsMention;
}

export interface NewsAdminFilters {
  search?: string;
  isDraft?: boolean;
  type?: NewsType;
}

export interface CreateNewsArticleInput {
  title: string;
  content: string;
  titleFr?: string | null;
  contentFr?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoTitleFr?: string | null;
  seoDescriptionFr?: string | null;
  imageUrl?: string;
  slug?: string;
  type?: NewsType;
}

export type UpdateNewsArticleInput = Omit<Partial<CreateNewsArticleInput>, "imageUrl"> & {
  imageUrl?: string | null;
};

export interface NewsNoteRecord {
  id: string;
  articleId: string;
  locale: NewsNoteLocale;
  quote: string;
  body: string;
  author: { id: string; userName: string };
  createdAt: Date;
  resolvedAt: Date | null;
}
