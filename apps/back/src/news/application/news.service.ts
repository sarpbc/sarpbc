import {
  excerptFromNewsContent,
  hasFrenchTranslation,
  isoWeekUtcRange,
  localizedNewsFields,
  toSlug,
} from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { sanitizeNewsHtml, sanitizePlainText } from "../../common/domain/html";
import { assertValidMatchBlocks } from "../domain/news-content.util";
import { DEFAULT_NEWS_TYPE } from "../domain/news-type";
import { assertNewsHasTitle, assertNewsPublishable, draftTitle } from "../domain/news-publication";
import type {
  NewsAdminFilters,
  NewsArticleRecord,
  CreateNewsArticleInput,
  UpdateNewsArticleInput,
} from "./models";
import type { NewsQueries, NewsTransaction, NewsComments, NewsIndexing } from "./ports";
import type {
  NewsArticleAdmin,
  NewsType,
  PaginatedNewsArticles,
  SupportedLocale,
} from "@sarpbc/types";

const NEWS_WEEK_SHORTS_LIMIT = 100;

export interface NewsArticleListItemResponse {
  id: string;
  title: string;
  slug: string;
  createdAt: Date;
  imageUrl: string | null;
  excerpt: string;
  commentCount: number;
  type: NewsType;
}

export interface NewsArticleResponse {
  id: string;
  author: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  slug: string;
  content: string;
  createdAt: Date;
  isDraft: boolean;
  imageUrl: string | null;
  type: NewsType;
}

export interface NewsWeekResponse {
  week: string;
  start: Date;
  end: Date;
  items: NewsArticleResponse[];
}

const optionalPlainText = (value: string | null | undefined) =>
  value === null || value === undefined ? null : sanitizePlainText(value).trim() || null;

const newsContent = (value: string) => {
  assertValidMatchBlocks(value);

  return sanitizeNewsHtml(value);
};

const firstFreeSlug: (
  base: string,
  articles: NewsQueries,
  suffix?: number,
) => Promise<string> = async (base, articles, suffix = 0) => {
  const slug = suffix === 0 ? base : `${base}-${suffix}`;

  return (await articles.findBySlug(slug)) ? await firstFreeSlug(base, articles, suffix + 1) : slug;
};

const mapListArticle = (article: NewsArticleRecord, locale: SupportedLocale, commentCount = 0) => {
  const { title, content } = localizedNewsFields(article, locale);

  return {
    commentCount,
    createdAt: article.createdAt,
    excerpt: excerptFromNewsContent(content),
    id: article.id,
    imageUrl: article.imageUrl,
    slug: article.slug,
    title,
    type: article.type,
  };
};

const localizedSeoFields = (article: NewsArticleRecord, locale: SupportedLocale) =>
  locale === "fr-FR" && hasFrenchTranslation(article)
    ? { seoDescription: article.seoDescriptionFr, seoTitle: article.seoTitleFr }
    : { seoDescription: article.seoDescription, seoTitle: article.seoTitle };

const mapArticle = (article: NewsArticleRecord, locale: SupportedLocale) => {
  const { title, content } = localizedNewsFields(article, locale);

  return {
    author: article.author.userName,
    content,
    createdAt: article.createdAt,
    id: article.id,
    imageUrl: article.imageUrl,
    isDraft: article.isDraft,
    slug: article.slug,
    title,
    type: article.type,
    ...localizedSeoFields(article, locale),
  };
};

const mapAdminArticle = (article: NewsArticleRecord) =>
  ({
    ...mapArticle(article, "en-US"),
    contentFr: article.contentFr,
    createdAt: article.createdAt.toISOString(),
    hasFrench: hasFrenchTranslation(article),
    publishedAt: article.publishedAt?.toISOString() ?? null,
    seoDescription: article.seoDescription,
    seoDescriptionFr: article.seoDescriptionFr,
    seoTitle: article.seoTitle,
    seoTitleFr: article.seoTitleFr,
    titleFr: article.titleFr,
  }) satisfies NewsArticleAdmin;

const generateUniqueSlug = async (source: string, articles: NewsQueries) => {
  const base = toSlug(source);

  if (!base) {
    throw new ConflictError(
      "Could not generate a URL slug from that title. Add a slug manually (letters, numbers, hyphens).",
    );
  }

  return await firstFreeSlug(base, articles);
};

const assertSlugAvailable = async (
  articles: NewsQueries,
  slug: string,
  excludeArticleId?: string,
) => {
  const existing = await articles.findBySlug(slug);

  if (existing && existing.id !== excludeArticleId) {
    throw new ConflictError(
      `An article with the slug "${slug}" already exists. Choose a different slug.`,
    );
  }
};

export class NewsService {
  constructor(
    private readonly newsRepository: NewsQueries,
    private readonly transaction: NewsTransaction,
    private readonly replyService: NewsComments,
    private readonly indexing: NewsIndexing,
  ) {}

  async create(dto: CreateNewsArticleInput, userId: string) {
    return (await this.transaction.run(async (scope) => {
      const author = await scope.users.findById(userId);

      if (!author) {
        throw new NotFoundError(`User with id "${userId}" not found`);
      }

      const title = sanitizePlainText(dto.title);

      const titleFr =
        dto.titleFr === null || dto.titleFr === undefined ? null : sanitizePlainText(dto.titleFr);

      assertNewsHasTitle({ title, titleFr });

      let slug: string;

      if (dto.slug !== undefined && dto.slug !== "") {
        slug = toSlug(dto.slug);

        if (!slug) {
          throw new ConflictError(
            "Enter a valid slug using letters, numbers, and hyphens (e.g. my-article).",
          );
        }

        await assertSlugAvailable(scope.articles, slug);
      } else {
        slug = await generateUniqueSlug(draftTitle({ title, titleFr }), scope.articles);
      }

      const article: NewsArticleRecord = {
        author,
        content: newsContent(dto.content),
        contentFr:
          dto.contentFr === null || dto.contentFr === undefined ? null : newsContent(dto.contentFr),
        createdAt: new Date(),
        id: crypto.randomUUID(),
        imageUrl: dto.imageUrl ?? null,
        isDraft: true,
        publishedAt: null,
        seoDescription: optionalPlainText(dto.seoDescription),
        seoDescriptionFr: optionalPlainText(dto.seoDescriptionFr),
        seoTitle: optionalPlainText(dto.seoTitle),
        seoTitleFr: optionalPlainText(dto.seoTitleFr),
        slug,
        title,
        titleFr,
        type: dto.type ?? DEFAULT_NEWS_TYPE,
        updatedAt: null,
      };

      await scope.articles.save(article);

      return mapAdminArticle(article);
    })) satisfies NewsArticleAdmin;
  }

  async findAllPublishedArticle(
    page: number,
    limit: number,
    locale: SupportedLocale = "en-US",
    type?: NewsType,
  ) {
    const [articles, total] = await this.newsRepository.listPublished(page, limit, type);

    const commentCounts = await this.replyService.countByTargetIds(
      "newsArticle",
      articles.map((article) => article.id),
    );

    return {
      data: articles.map((article) =>
        mapListArticle(article, locale, commentCounts.get(article.id) ?? 0),
      ),
      limit,
      page,
      total,
    };
  }

  async findPublishedShortsByWeek(week: string, locale: SupportedLocale = "en-US") {
    const range = isoWeekUtcRange(week);

    if (!range) {
      throw new InvalidInputError("Week must be an ISO week id (e.g. 2026-W36).");
    }

    const articles = await this.newsRepository.listWeek(
      range.start,
      range.end,
      NEWS_WEEK_SHORTS_LIMIT,
    );

    return {
      end: range.end,
      items: articles.map((article) => mapArticle(article, locale)),
      start: range.start,
      week,
    };
  }

  async findAll(page: number, limit: number, filters: NewsAdminFilters) {
    const [articles, total] = await this.newsRepository.listAdmin(page, limit, filters);

    return {
      data: articles.map((a) => mapAdminArticle(a)),
      limit,
      page,
      total,
    } satisfies PaginatedNewsArticles;
  }

  async findOneBySlug(slug: string, locale: SupportedLocale = "en-US") {
    const article = await this.newsRepository.findBySlug(slug);

    if (!article) {
      throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
    }

    if (article.isDraft) {
      throw new NotFoundError(`News article with slug "${slug}" not found`);
    }

    return mapArticle(article, locale);
  }

  async findOneAdminBySlug(slug: string) {
    const article = await this.newsRepository.findBySlug(slug);

    if (!article) {
      throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
    }

    return mapAdminArticle(article) satisfies NewsArticleAdmin;
  }

  async findOneAdminByIdOrSlug(idOrSlug: string) {
    const bySlug = await this.newsRepository.findBySlug(idOrSlug);

    if (bySlug) {
      return mapAdminArticle(bySlug) satisfies NewsArticleAdmin;
    }

    const byId = await this.newsRepository.findById(idOrSlug);

    if (byId) {
      return mapAdminArticle(byId) satisfies NewsArticleAdmin;
    }

    throw new NotFoundError(
      `News article "${idOrSlug}" was not found. Use list_news_articles to find the correct slug or id.`,
    );
  }

  async findArticleIdBySlug(slug: string) {
    const article = await this.newsRepository.findBySlug(slug);

    if (!article) {
      throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
    }

    return article.id;
  }

  async update(slug: string, dto: UpdateNewsArticleInput) {
    const result = await this.transaction.run(async (scope) => {
      const article = await scope.articles.findBySlug(slug);

      if (!article) {
        throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
      }

      if (dto.title !== undefined) {
        article.title = sanitizePlainText(dto.title);
      }

      if (dto.content !== undefined) {
        article.content = newsContent(dto.content);
      }

      if (dto.titleFr !== undefined) {
        article.titleFr = dto.titleFr === null ? null : sanitizePlainText(dto.titleFr);
      }

      if (dto.contentFr !== undefined) {
        article.contentFr = dto.contentFr === null ? null : newsContent(dto.contentFr);
      }

      if (dto.seoTitle !== undefined) {
        article.seoTitle = optionalPlainText(dto.seoTitle);
      }

      if (dto.seoDescription !== undefined) {
        article.seoDescription = optionalPlainText(dto.seoDescription);
      }

      if (dto.seoTitleFr !== undefined) {
        article.seoTitleFr = optionalPlainText(dto.seoTitleFr);
      }

      if (dto.seoDescriptionFr !== undefined) {
        article.seoDescriptionFr = optionalPlainText(dto.seoDescriptionFr);
      }

      if (dto.imageUrl !== undefined) {
        article.imageUrl = dto.imageUrl ?? null;
      }

      if (dto.slug !== undefined) {
        const nextSlug = toSlug(dto.slug);

        if (!nextSlug) {
          throw new ConflictError(
            "Enter a valid slug using letters, numbers, and hyphens (e.g. my-article).",
          );
        }

        if (nextSlug !== article.slug) {
          await assertSlugAvailable(scope.articles, nextSlug, article.id);
          article.slug = nextSlug;
        }
      }

      if (dto.type !== undefined) {
        article.type = dto.type;
      }

      assertNewsHasTitle(article);

      if (!article.isDraft) {
        assertNewsPublishable(article);
      }

      await scope.articles.save(article);

      return mapAdminArticle(article);
    });

    if (!result.isDraft) {
      await this.indexing.submitNewsSlugs([slug, result.slug]);
    }

    return result satisfies NewsArticleAdmin;
  }

  async setDraftStatus(slug: string, isDraft: boolean) {
    const changed = await this.transaction.run(async (scope) => {
      const article = await scope.articles.findBySlug(slug);

      if (!article) {
        throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
      }

      if (!isDraft) {
        assertNewsPublishable(article);
      }

      const wasDraft = article.isDraft;
      article.isDraft = isDraft;

      if (!isDraft && article.publishedAt === null) {
        article.publishedAt = new Date();
      }

      await scope.articles.save(article);

      return wasDraft !== isDraft;
    });

    if (changed) {
      await this.indexing.submitNewsSlugs([slug]);
    }
  }

  async delete(slug: string) {
    const wasPublished = await this.transaction.run(async (scope) => {
      const article = await scope.articles.findBySlug(slug);

      if (!article) {
        throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
      }

      await scope.replies.deleteAllForTarget("newsArticle", article.id);
      await scope.articles.delete(article);

      return !article.isDraft;
    });

    if (wasPublished) {
      await this.indexing.submitNewsSlugs([slug]);
    }
  }
}
