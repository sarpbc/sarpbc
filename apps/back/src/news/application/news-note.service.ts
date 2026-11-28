import type { NewsNote, NewsNoteInput } from "@sarpbc/types";
import { ForbiddenError } from "../../common/domain/errors/forbidden-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { parseNewsNote } from "../domain/news-note";
import type { NewsNoteRecord } from "./models";
import type { NewsNoteStore, NewsQueries, NewsWriteScope } from "./ports";

const mapNote = (note: NewsNoteRecord) =>
  ({
    author: note.author,
    body: note.body,
    createdAt: note.createdAt.toISOString(),
    id: note.id,
    locale: note.locale,
    quote: note.quote,
    resolvedAt: note.resolvedAt?.toISOString() ?? null,
  }) satisfies NewsNote;

export class NewsNoteService {
  constructor(
    private readonly articles: Pick<NewsQueries, "findBySlug">,
    private readonly users: NewsWriteScope["users"],
    private readonly notes: NewsNoteStore,
  ) {}

  async list(slug: string) {
    const articleId = await this.requireArticleId(slug);
    const notes = await this.notes.listForArticle(articleId);

    return notes.map(mapNote) satisfies NewsNote[];
  }

  async create(slug: string, authorId: string, input: NewsNoteInput) {
    const fields = parseNewsNote(input);
    const articleId = await this.requireArticleId(slug);
    const author = await this.users.findById(authorId);

    if (!author) {
      throw new NotFoundError(`User with id "${authorId}" not found`);
    }

    const note: NewsNoteRecord = {
      ...fields,
      articleId,
      author: { id: author.id, userName: author.userName },
      createdAt: new Date(),
      id: crypto.randomUUID(),
      resolvedAt: null,
    };

    await this.notes.save(note);

    return mapNote(note) satisfies NewsNote;
  }

  async setResolved(id: string, resolved: boolean) {
    const note = await this.requireNote(id);

    if (resolved !== (note.resolvedAt !== null)) {
      note.resolvedAt = resolved ? new Date() : null;
      await this.notes.save(note);
    }

    return mapNote(note) satisfies NewsNote;
  }

  async remove(id: string, userId: string) {
    const note = await this.requireNote(id);

    if (note.author.id !== userId) {
      throw new ForbiddenError("Only the author of a review note can delete it.");
    }

    await this.notes.remove(id);
  }

  private async requireArticleId(slug: string) {
    const article = await this.articles.findBySlug(slug);

    if (!article) {
      throw new NotFoundError(`NewsArticle with slug "${slug}" not found`);
    }

    return article.id;
  }

  private async requireNote(id: string) {
    const note = await this.notes.find(id);

    if (!note) {
      throw new NotFoundError("Review note not found");
    }

    return note;
  }
}
