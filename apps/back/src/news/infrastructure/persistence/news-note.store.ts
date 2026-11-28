import type { EntityManager } from "@mikro-orm/postgresql";
import { User } from "../../../user/infrastructure/user-persistence";
import type { NewsNoteRecord } from "../../application/models";
import type { NewsNoteStore } from "../../application/ports";
import { NewsArticle } from "./news-article.entity";
import { NewsNote } from "./news-note.entity";

const toRecord = (row: NewsNote) => ({
  articleId: row.article.id,
  author: { id: row.author.id, userName: row.author.userName },
  body: row.body,
  createdAt: new Date(row.createdAt),
  id: row.id,
  locale: row.locale,
  quote: row.quote,
  resolvedAt: row.resolvedAt ? new Date(row.resolvedAt) : null,
});

export class MikroNewsNoteStore implements NewsNoteStore {
  constructor(private readonly em: EntityManager) {}

  async listForArticle(articleId: string) {
    const rows = await this.em.find(
      NewsNote,
      { article: articleId },
      { orderBy: { createdAt: "ASC" }, populate: ["author"] },
    );

    return rows.map(toRecord) satisfies NewsNoteRecord[];
  }

  async find(id: string) {
    const row = await this.em.findOne(NewsNote, { id }, { populate: ["author"] });

    return row ? toRecord(row) : null;
  }

  async save(note: NewsNoteRecord) {
    const row = (await this.em.findOne(NewsNote, { id: note.id })) ?? new NewsNote();
    row.id = note.id;
    row.article = this.em.getReference(NewsArticle, note.articleId);
    row.author = this.em.getReference(User, note.author.id);
    row.locale = note.locale;
    row.quote = note.quote;
    row.body = note.body;
    row.createdAt = note.createdAt;
    row.resolvedAt = note.resolvedAt;
    await this.em.persist(row).flush();
  }

  async remove(id: string) {
    await this.em.nativeDelete(NewsNote, { id });
  }
}
