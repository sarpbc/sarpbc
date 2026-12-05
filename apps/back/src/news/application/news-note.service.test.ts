import { describe, expect, it } from "vitest";
import { ForbiddenError } from "../../common/domain/errors/forbidden-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { NewsArticleRecord, NewsNoteRecord } from "./models";
import { NewsNoteService } from "./news-note.service";
import type { NewsNoteStore } from "./ports";

const UNKNOWN_ID = "0b6e3d8a-1f2c-4e5d-8a9b-7c6d5e4f3a2b";

const article = {
  author: { id: "author-1", userName: "writer" },
  content: "Vatira joins Karmine Corp.",
  contentFr: null,
  createdAt: new Date("2026-11-01T10:00:00Z"),
  id: "article-1",
  imageUrl: null,
  isDraft: true,
  publishedAt: null,
  seoDescription: null,
  seoDescriptionFr: null,
  seoTitle: null,
  seoTitleFr: null,
  slug: "vatira-joins-kc",
  title: "Vatira joins KC",
  titleFr: null,
  type: "short",
  updatedAt: null,
} satisfies NewsArticleRecord;

const users = new Map([
  ["editor-1", { id: "editor-1", userName: "editor" }],
  ["editor-2", { id: "editor-2", userName: "reviewer" }],
]);

const memoryNotes = () => {
  const rows = new Map<string, NewsNoteRecord>();

  return {
    find: async (id) => await Promise.resolve(rows.get(id) ?? null),
    listForArticle: async (articleId) =>
      await Promise.resolve([...rows.values()].filter((note) => note.articleId === articleId)),
    remove: async (id) => {
      rows.delete(id);
      await Promise.resolve();
    },
    save: async (note) => {
      rows.set(note.id, { ...note });
      await Promise.resolve();
    },
  } satisfies NewsNoteStore;
};

const service = () =>
  new NewsNoteService(
    { findBySlug: async (slug) => await Promise.resolve(slug === article.slug ? article : null) },
    { findById: async (id) => await Promise.resolve(users.get(id) ?? null) },
    memoryNotes(),
  );

const input = {
  body: "  Cite the club announcement.  ",
  locale: "en",
  quote: " joins Karmine ",
} as const;

describe(NewsNoteService, () => {
  it("adds a trimmed note to an article and lists it", async () => {
    const notes = service();

    const note = await notes.create(article.slug, "editor-1", input);

    expect(note).toMatchObject({
      author: { id: "editor-1", userName: "editor" },
      body: "Cite the club announcement.",
      locale: "en",
      quote: "joins Karmine",
      resolvedAt: null,
    });
    await expect(notes.list(article.slug)).resolves.toStrictEqual([note]);
  });

  it("resolves and reopens a note", async () => {
    const notes = service();
    const { id } = await notes.create(article.slug, "editor-1", input);

    const resolved = await notes.setResolved(id, true);
    expect(resolved.resolvedAt).toStrictEqual(expect.any(String));
    await expect(notes.setResolved(id, true)).resolves.toStrictEqual(resolved);

    await expect(notes.setResolved(id, false)).resolves.toMatchObject({ resolvedAt: null });
  });

  it("lets only the author delete a note", async () => {
    const notes = service();
    const { id } = await notes.create(article.slug, "editor-1", input);

    await expect(notes.remove(id, "editor-2")).rejects.toThrow(ForbiddenError);

    await notes.remove(id, "editor-1");
    await expect(notes.list(article.slug)).resolves.toStrictEqual([]);
    await expect(notes.remove(id, "editor-1")).rejects.toThrow(NotFoundError);
  });

  it("refuses an empty note, an unknown article and an unknown note", async () => {
    const notes = service();

    await expect(notes.create(article.slug, "editor-1", { ...input, body: "   " })).rejects.toThrow(
      InvalidInputError,
    );
    await expect(notes.create("missing", "editor-1", input)).rejects.toThrow(NotFoundError);
    await expect(notes.list("missing")).rejects.toThrow(NotFoundError);
    await expect(notes.setResolved(UNKNOWN_ID, true)).rejects.toThrow(NotFoundError);
  });
});
