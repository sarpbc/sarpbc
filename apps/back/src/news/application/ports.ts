import type {
  NewsAdminFilters,
  NewsArticleRecord,
  NewsNoteRecord,
  NewsPublishedFilters,
} from "./models";
import type { Author } from "../../common/domain/author";

export interface NewsQueries {
  findBySlug: (slug: string) => Promise<NewsArticleRecord | null>;
  findById: (id: string) => Promise<NewsArticleRecord | null>;
  listPublished: (
    page: number,
    limit: number,
    filters?: NewsPublishedFilters,
  ) => Promise<[NewsArticleRecord[], number]>;
  listRelated: (articleId: string, limit: number) => Promise<NewsArticleRecord[]>;
  listWeek: (start: Date, end: Date, limit: number) => Promise<NewsArticleRecord[]>;
  listAdmin: (
    page: number,
    limit: number,
    filters: NewsAdminFilters,
  ) => Promise<[NewsArticleRecord[], number]>;
}

export interface NewsWriteScope {
  articles: NewsQueries & {
    save: (article: NewsArticleRecord) => Promise<void>;
    delete: (article: NewsArticleRecord) => Promise<void>;
  };
  users: { findById: (id: string) => Promise<Author | null> };
  replies: { deleteAllForTarget: (type: "newsArticle", id: string) => Promise<void> };
}

export interface NewsTransaction {
  run: <T>(work: (scope: NewsWriteScope) => Promise<T>) => Promise<T>;
}

export interface NewsComments {
  countByTargetIds: (type: "newsArticle", ids: string[]) => Promise<Map<string, number>>;
}

export interface NewsIndexing {
  submitNewsSlugs: (slugs: string[]) => Promise<void>;
}

export interface NewsTweets {
  captureContent: (contents: readonly (string | null | undefined)[]) => Promise<void>;
}

export interface NewsNoteStore {
  listForArticle: (articleId: string) => Promise<NewsNoteRecord[]>;
  find: (id: string) => Promise<NewsNoteRecord | null>;
  save: (note: NewsNoteRecord) => Promise<void>;
  remove: (id: string) => Promise<void>;
}
