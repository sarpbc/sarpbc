import type { EntityManager } from "@mikro-orm/postgresql";
import { z } from "zod";
import { Post } from "./post.entity";
import { PostTranslation } from "./post-translation.entity";
import { Topic } from "./topic.entity";
import { User } from "../../../user/infrastructure/user-persistence";
import { postSnapshot } from "./forum.mapper";
import type { EntityRef } from "../../../common/domain/entity-ref";
import type { NewPostRecord, PostRecord, TranslationRecord } from "../../application/models";
import type { PostStore } from "../../application/ports";

const populate = ["author", "topic"] as const;

const activityRows = z.array(
  z.object({
    id: z.string(),
    last_activity: z.coerce.date(),
    public_id: z.number().int().positive(),
    reply_count: z.coerce.number().int().nonnegative(),
    title: z.string(),
  }),
);

export class MikroPostStore implements PostStore {
  constructor(private readonly em: EntityManager) {}

  async findPaginated({ limit = 20, offset = 0 }: { limit?: number; offset?: number }) {
    const rows = await this.em.find(
      Post,
      {},
      { limit, offset, orderBy: { createdAt: "DESC" }, populate },
    );

    return rows.map(postSnapshot);
  }

  async findByTopicId(id: string) {
    const rows = await this.em.find(Post, { topic: { id } }, { populate });

    return rows.map(postSnapshot);
  }

  async findById(id: string) {
    const row = await this.em.findOne(Post, { id }, { populate });

    return row && postSnapshot(row);
  }

  async findWithDetails(ref: EntityRef) {
    const row = await this.em.findOne(
      Post,
      ref.kind === "publicId" ? { publicId: ref.value } : { id: ref.value },
      { populate: [...populate, "translations"] },
    );

    return row && postSnapshot(row);
  }

  async findLatestByUser(id: string) {
    const row = await this.em.findOne(
      Post,
      { author: { id } },
      { orderBy: { createdAt: "DESC" }, populate },
    );

    return row && postSnapshot(row);
  }

  async findRecentActivity(limit: number) {
    const rows = activityRows.parse(
      await this.em.getConnection().execute(
        `
      SELECT
        p.id,
        p.public_id,
        p.title,
        p.created_at,
        COALESCE(MAX(r.created_at), p.created_at) as last_activity,
        COUNT(r.id) as reply_count
      FROM post p
      LEFT JOIN reply r ON p.id = r.post_id
      GROUP BY p.id, p.public_id, p.title, p.created_at
      ORDER BY COALESCE(MAX(r.created_at), p.created_at) DESC
      LIMIT ?
    `,
        [limit],
      ),
    );

    return rows.map((row) => ({
      id: row.id,
      lastActivity: row.last_activity,
      publicId: row.public_id,
      replyCount: row.reply_count,
      title: row.title,
    }));
  }

  async save(model: NewPostRecord) {
    const row = (await this.em.findOne(Post, { id: model.id })) ?? new Post();
    row.id = model.id;
    row.title = model.title;
    row.content = model.content;
    row.postType = model.postType;
    row.createdAt = model.createdAt;
    row.updatedAt = model.updatedAt;
    row.author = this.em.getReference(User, model.author.id);
    row.topic = this.em.getReference(Topic, model.topic.id);
    this.em.persist(row);
  }

  async saveTranslation(model: TranslationRecord) {
    const row = new PostTranslation();
    row.id = model.id;
    row.post = this.em.getReference(Post, model.post.id);
    row.locale = model.locale;
    row.title = model.title;
    row.content = model.content;
    row.createdAt = model.createdAt;
    row.updatedAt = model.updatedAt;
    this.em.persist(row);
  }

  async deleteTranslations(post: PostRecord) {
    this.em.remove(await this.em.findAll(PostTranslation, { where: { post: { id: post.id } } }));
  }

  async delete(post: PostRecord) {
    const row = await this.em.findOne(Post, { id: post.id });

    if (row) {
      this.em.remove(row);
    }
  }
}
