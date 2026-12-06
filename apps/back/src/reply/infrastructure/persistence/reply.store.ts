import type { EntityManager } from "@mikro-orm/postgresql";
import type { FilterQuery } from "@mikro-orm/core";
import type { ReplyTargetType } from "@sarpbc/types";
import { z } from "zod";
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from "../../../common/infrastructure/persistence/constraint-violation";
import { Post } from "../../../forum/infrastructure/forum-persistence";
import { NewsArticle } from "../../../news/infrastructure/news-persistence";
import { Match } from "../../../tournament/infrastructure/competition-persistence";
import { User } from "../../../user/infrastructure/user-persistence";
import type { ReplyRecord } from "../../application/models";
import type { ReplyFindOptions, ReplyReportRecord, ReplyWrites } from "../../application/ports";
import { REPLY_TARGETS, replyAlreadyReported, replyStillReferenced } from "../../domain/reply";
import { Reply } from "./reply.entity";
import { ReplyReport } from "./reply-report.entity";
import { REPLY_POPULATE, replySnapshot } from "./reply.mapper";

const populate = [...REPLY_POPULATE];

const onTarget = (type: ReplyTargetType, target: { id: string } | { $in: string[] }) => ({
  [REPLY_TARGETS[type].field]: target,
});

const moderationRows = z.array(z.object({ id: z.string(), report_count: z.coerce.number() }));

export class MikroReplyStore implements ReplyWrites {
  constructor(private readonly em: EntityManager) {}

  async findByTarget(type: ReplyTargetType, id: string, options: ReplyFindOptions = {}) {
    const where: FilterQuery<Reply> = onTarget(type, { id });

    if (options.includeHidden !== true) {
      where.hiddenAt = null;
    }

    if (options.rootsOnly === true) {
      where.replyTo = null;
    }

    const rows = await this.em.find(Reply, where, {
      limit: options.limit,
      offset: options.offset,
      orderBy: { createdAt: REPLY_TARGETS[type].sortOrder },
      populate,
    });

    return rows.map(replySnapshot);
  }

  async findById(id: string) {
    const row = await this.em.findOne(Reply, { id }, { populate });

    return row && replySnapshot(row);
  }

  async findLatestByUser(id: string) {
    const row = await this.em.findOne(
      Reply,
      { author: { id } },
      { orderBy: { createdAt: "desc" }, populate },
    );

    return row && replySnapshot(row);
  }

  async countRootsByTarget(type: ReplyTargetType, id: string) {
    return await this.em.count(Reply, { ...onTarget(type, { id }), hiddenAt: null, replyTo: null });
  }

  async countByTargetIds(type: ReplyTargetType, ids: string[]) {
    if (ids.length === 0) {
      return new Map<string, number>();
    }

    const counts = await this.em.getRepository(Reply).countBy(REPLY_TARGETS[type].field, {
      where: { ...onTarget(type, { $in: ids }), hiddenAt: null },
    });

    return new Map(Object.entries(counts));
  }

  async findDescendantsForRoots(type: ReplyTargetType, id: string, roots: string[]) {
    if (roots.length === 0) {
      return [];
    }

    const nonRoots = await this.em.find(
      Reply,
      { ...onTarget(type, { id }), hiddenAt: null, replyTo: { $ne: null } },
      { orderBy: { createdAt: "asc" }, populate },
    );

    const reached = new Set(roots);
    const descendants: Reply[] = [];
    let grew = true;

    while (grew) {
      grew = false;

      for (const reply of nonRoots) {
        if (!reached.has(reply.id) && reply.replyTo && reached.has(reply.replyTo.id)) {
          reached.add(reply.id);
          descendants.push(reply);
          grew = true;
        }
      }
    }

    return descendants.map(replySnapshot);
  }

  async findChildren(id: string) {
    const rows = await this.em.find(Reply, { replyTo: { id } }, { populate });

    return rows.map(replySnapshot);
  }

  async findRecentForModeration(limit: number) {
    const counts = moderationRows.parse(
      await this.em.getConnection().execute(
        `
        SELECT
          r.id,
          COUNT(rr.id) AS report_count
        FROM reply r
        LEFT JOIN reply_report rr ON r.id = rr.reply_id
        GROUP BY r.id
        ORDER BY COUNT(rr.id) DESC, r.created_at DESC
        LIMIT ?
      `,
        [limit],
      ),
    );

    if (counts.length === 0) {
      return [];
    }

    const rows = await this.em.find(
      Reply,
      { id: { $in: counts.map((row) => row.id) } },
      { populate },
    );

    const byId = new Map(rows.map((row) => [row.id, row]));

    return counts.flatMap(({ id, report_count }) => {
      const row = byId.get(id);

      return row ? [{ reply: replySnapshot(row), reportCount: report_count }] : [];
    });
  }

  async save(model: ReplyRecord) {
    const row = (await this.em.findOne(Reply, { id: model.id })) ?? new Reply();
    row.id = model.id;
    row.content = model.content;
    row.createdAt = model.createdAt;
    row.hiddenAt = model.hiddenAt;
    row.author = this.em.getReference(User, model.author.id);
    row.replyTo = model.replyTo && this.em.getReference(Reply, model.replyTo.id);
    row.post = model.post && this.em.getReference(Post, model.post.id);
    row.newsArticle = model.newsArticle && this.em.getReference(NewsArticle, model.newsArticle.id);
    row.match = model.match && this.em.getReference(Match, model.match.id);
    this.em.persist(row);
  }

  async delete(model: ReplyRecord) {
    const row = await this.em.findOne(Reply, { id: model.id });

    if (!row) {
      return;
    }

    this.em.remove(row);

    try {
      await this.em.flush();
    } catch (error) {
      throw isForeignKeyViolation(error) ? replyStillReferenced() : error;
    }
  }
}

export const replyReports = (em: EntityManager) => ({
  async findByReplyAndReporter(replyId: string, userId: string) {
    const row = await em.findOne(ReplyReport, {
      reply: { id: replyId },
      reporter: { id: userId },
    });

    return (
      row && {
        createdAt: new Date(row.createdAt),
        id: row.id,
        reason: row.reason,
        reply: { id: row.reply.id },
        reporter: { id: row.reporter.id },
      }
    );
  },
  async save(model: ReplyReportRecord) {
    const row = new ReplyReport();
    row.id = model.id;
    row.reply = em.getReference(Reply, model.reply.id);
    row.reporter = em.getReference(User, model.reporter.id);
    row.reason = model.reason;
    row.createdAt = model.createdAt;
    em.persist(row);

    try {
      await em.flush();
    } catch (error) {
      throw isUniqueViolation(error) ? replyAlreadyReported() : error;
    }
  },
});
