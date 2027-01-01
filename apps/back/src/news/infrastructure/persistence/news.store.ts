import type { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import { isUniqueViolation } from "../../../common/infrastructure/persistence/constraint-violation";
import { NewsArticle } from "./news-article.entity";
import { NewsMention } from "./news-mention.entity";
import { MikroNewsMentionIndex } from "./news-mention.index";
import { User } from "../../../user/infrastructure/user-persistence";
import { WEEKLY_DIGEST_NEWS_TYPE } from "../../domain/news-type";
import type {
  NewsAdminFilters,
  NewsArticleRecord,
  NewsPublishedFilters,
} from "../../application/models";
import type { NewsWriteScope } from "../../application/ports";

const newsSnapshot = (row: NewsArticle) => ({
  author: { id: row.author.id, userName: row.author.userName },
  content: row.content,
  contentFr: row.contentFr,
  createdAt: new Date(row.createdAt),
  id: row.id,
  imageUrl: row.imageUrl,
  isDraft: row.isDraft,
  publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
  seoDescription: row.seoDescription,
  seoDescriptionFr: row.seoDescriptionFr,
  seoTitle: row.seoTitle,
  seoTitleFr: row.seoTitleFr,
  slug: row.slug,
  title: row.title,
  titleFr: row.titleFr,
  type: row.type,
  updatedAt: row.updatedAt ? new Date(row.updatedAt) : null,
});

const relatedRows = z.array(z.object({ id: z.string() }));

type NewsStore = NewsWriteScope["articles"];

export class MikroNewsStore implements NewsStore {
  constructor(private readonly em: EntityManager) {}
  async findBySlug(slug: string) {
    const row = await this.em.findOne(NewsArticle, { slug }, { populate: ["author"] });

    return row && newsSnapshot(row);
  }
  async findById(id: string) {
    const row = await this.em.findOne(NewsArticle, { id }, { populate: ["author"] });

    return row && newsSnapshot(row);
  }
  async listPublished(page: number, limit: number, { type, mention }: NewsPublishedFilters = {}) {
    const mentioning = mention
      ? await this.em.find(NewsMention, mention, { fields: ["article"] })
      : null;

    if (mentioning?.length === 0) {
      return [[], 0] satisfies [NewsArticleRecord[], number];
    }

    const [rows, total] = await this.em.findAndCount(
      NewsArticle,
      {
        isDraft: false,
        ...(type !== undefined && { type }),
        ...(mentioning && { id: { $in: mentioning.map((row) => row.article.id) } }),
      },
      { limit, offset: page * limit, orderBy: { publishedAt: "DESC" }, populate: ["author"] },
    );

    return [rows.map(newsSnapshot), total] satisfies [NewsArticleRecord[], number];
  }
  async listRelated(articleId: string, limit: number) {
    const ids = relatedRows
      .parse(
        await this.em.execute(
          `select "a"."id"
          from "news_mention" "own"
          join "news_mention" "other" on "other"."kind" = "own"."kind" and "other"."slug" = "own"."slug" and "other"."article_id" <> "own"."article_id"
          join "news_article" "a" on "a"."id" = "other"."article_id" and "a"."is_draft" = false
          where "own"."article_id" = ?
          group by "a"."id"
          order by count(*) desc, "a"."published_at" desc
          limit ?`,
          [articleId, limit],
        ),
      )
      .map((row) => row.id);

    const rows = await this.em.find(NewsArticle, { id: { $in: ids } }, { populate: ["author"] });

    return rows
      .toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
      .map(newsSnapshot) satisfies NewsArticleRecord[];
  }
  async listWeek(start: Date, end: Date, limit: number) {
    const rows = await this.em.find(
      NewsArticle,
      { isDraft: false, publishedAt: { $gte: start, $lt: end }, type: WEEKLY_DIGEST_NEWS_TYPE },
      { limit, orderBy: { publishedAt: "DESC" }, populate: ["author"] },
    );

    return rows.map(newsSnapshot);
  }
  async listAdmin(page: number, limit: number, { search, isDraft, type }: NewsAdminFilters) {
    const [rows, total] = await this.em.findAndCount(
      NewsArticle,
      {
        ...(search !== undefined && {
          $or: [{ title: { $ilike: `%${search}%` } }, { titleFr: { $ilike: `%${search}%` } }],
        }),
        ...(isDraft !== undefined && { isDraft }),
        ...(type !== undefined && { type }),
      },
      { limit, offset: page * limit, orderBy: { createdAt: "DESC" }, populate: ["author"] },
    );

    return [rows.map(newsSnapshot), total] satisfies [NewsArticleRecord[], number];
  }
  async save(model: NewsArticleRecord) {
    const row = (await this.em.findOne(NewsArticle, { id: model.id })) ?? new NewsArticle();
    row.id = model.id;
    row.slug = model.slug;
    row.title = model.title;
    row.content = model.content;
    row.titleFr = model.titleFr;
    row.contentFr = model.contentFr;
    row.seoTitle = model.seoTitle;
    row.seoDescription = model.seoDescription;
    row.seoTitleFr = model.seoTitleFr;
    row.seoDescriptionFr = model.seoDescriptionFr;
    row.author = this.em.getReference(User, model.author.id);
    row.createdAt = model.createdAt;
    row.updatedAt = model.updatedAt;
    row.isDraft = model.isDraft;
    row.publishedAt = model.publishedAt;
    row.imageUrl = model.imageUrl;
    row.type = model.type;
    this.em.persist(row);

    try {
      await this.em.flush();
    } catch (error) {
      throw isUniqueViolation(error)
        ? new ConflictError("An article with this slug already exists. Choose a different slug.")
        : error;
    }

    await new MikroNewsMentionIndex(this.em).reindex(row.id, [row.content, row.contentFr]);
  }
  async delete(model: NewsArticleRecord) {
    const row = await this.em.findOne(NewsArticle, { id: model.id });

    if (row) {
      this.em.remove(row);
    }
  }
}
