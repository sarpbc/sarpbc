import { beforeEach, describe, expect, it } from "vitest";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { NewsService } from "./news.service";
import type { NewsArticleRecord } from "./models";
import type { NewsComments, NewsIndexing, NewsTweets } from "./ports";
import { MemoryNewsStore } from "./news-store.test-utils";

const comments: NewsComments = {
  countByTargetIds: async () => await Promise.resolve(new Map<string, number>()),
};

const noTweets: NewsTweets = { captureContent: async () => {} };

const draftArticle = (overrides: Partial<NewsArticleRecord>) => {
  const base = {
    author: { id: "editor", userName: "Editor" },
    content: "Final results",
    contentFr: null,
    createdAt: new Date("2026-10-17T12:00:00Z"),
    id: "news-1",
    imageUrl: null,
    isDraft: false,
    publishedAt: new Date("2026-10-17T12:00:00Z"),
    seoDescription: null,
    seoDescriptionFr: null,
    seoTitle: null,
    seoTitleFr: null,
    slug: "old-slug",
    title: "RLCS final",
    titleFr: null,
    type: "article",
    updatedAt: null,
  } satisfies NewsArticleRecord;

  return { ...base, ...overrides };
};

const short = (title: string, publishedAt: string, isDraft = false) =>
  draftArticle({
    id: title,
    isDraft,
    publishedAt: new Date(publishedAt),
    slug: title,
    title,
    type: "short",
  });

const noIndexing: NewsIndexing = {
  submitNewsSlugs: async () => {
    await Promise.resolve();
  },
};

const serviceOver = (store: MemoryNewsStore) =>
  new NewsService(store, store.transaction, comments, noIndexing, noTweets);

describe("NewsService findPublishedShortsByWeek", () => {
  it("rejects an invalid ISO week id", async () => {
    const service = serviceOver(new MemoryNewsStore());

    await expect(service.findPublishedShortsByWeek("2026-W99")).rejects.toBeInstanceOf(
      InvalidInputError,
    );
  });

  it("loads published shorts in that UTC week newest first", async () => {
    const service = serviceOver(
      new MemoryNewsStore([
        short("before", "2026-08-30T23:59:59.000Z"),
        short("monday", "2026-08-31T00:00:00.000Z"),
        short("sunday", "2026-09-06T23:59:59.000Z"),
        {
          ...short("drafted earlier", "2026-09-03T10:00:00.000Z"),
          createdAt: new Date("2026-08-20T10:00:00.000Z"),
        },
        short("draft", "2026-09-02T10:00:00.000Z", true),
        short("after", "2026-09-07T00:00:00.000Z"),
      ]),
    );

    const week = await service.findPublishedShortsByWeek("2026-W36", "en-US");

    expect(week.start).toStrictEqual(new Date("2026-08-31T00:00:00.000Z"));
    expect(week.end).toStrictEqual(new Date("2026-09-07T00:00:00.000Z"));
    expect(week.items.map(({ title }) => title)).toStrictEqual([
      "sunday",
      "drafted earlier",
      "monday",
    ]);
  });
});

const mentioning = (slug: string, content: string, publishedAt: string, isDraft = false) =>
  draftArticle({ content, id: slug, isDraft, publishedAt: new Date(publishedAt), slug });

const ZEN = ':player{slug="zen" label="zen"}';
const ATOW = ':player{slug="atow" label="Atow"}';
const VITALITY = ':team{slug="vitality" label="Vitality"}';

const mentionStore = () =>
  new MemoryNewsStore([
    mentioning("zen-leaves", `${ZEN} leaves ${VITALITY}.`, "2026-12-01T10:00:00Z"),
    mentioning("zen-atow-win", `${ZEN} and ${ATOW} win.`, "2026-11-01T10:00:00Z"),
    mentioning("vitality-roster", `${VITALITY} sign ${ZEN}.`, "2026-10-01T10:00:00Z"),
    mentioning("atow-interview", `${ATOW} speaks.`, "2026-12-05T10:00:00Z"),
    mentioning("zen-draft", `${ZEN} and ${VITALITY} again.`, "2026-12-06T10:00:00Z", true),
    mentioning("worlds", "[Worlds](/tournaments/rlcs-worlds-2026) recap.", "2026-09-01T10:00:00Z"),
  ]);

describe("NewsService mentions", () => {
  it("lists the published articles that name a player, newest first", async () => {
    const page = await serviceOver(mentionStore()).findAllPublishedArticle(0, 10, "en-US", {
      mention: { kind: "player", slug: "zen" },
    });

    expect(page.total).toBe(3);
    expect(page.data.map(({ slug }) => slug)).toStrictEqual([
      "zen-leaves",
      "zen-atow-win",
      "vitality-roster",
    ]);
  });

  it("lists the articles that link to a tournament", async () => {
    const page = await serviceOver(mentionStore()).findAllPublishedArticle(0, 10, "en-US", {
      mention: { kind: "tournament", slug: "rlcs-worlds-2026" },
    });

    expect(page.data.map(({ slug }) => slug)).toStrictEqual(["worlds"]);
  });

  it("relates articles by shared mentions, most shared first, then newest", async () => {
    const related = await serviceOver(mentionStore()).findRelated("zen-leaves");

    expect(related.data.map(({ slug }) => slug)).toStrictEqual(["vitality-roster", "zen-atow-win"]);
  });

  it("relates nothing to an article without mentions", async () => {
    const news = mentionStore();
    await news.save(mentioning("plain", "No names here.", "2026-12-07T10:00:00Z"));

    const related = await serviceOver(news).findRelated("plain");

    expect(related.data).toStrictEqual([]);
  });

  it("refuses the related articles of a draft", async () => {
    await expect(serviceOver(mentionStore()).findRelated("zen-draft")).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe("news publication notifications", () => {
  let store: MemoryNewsStore;
  let article: NewsArticleRecord;
  let committedAtSubmission: boolean[];
  let submissions: string[][];
  let service: NewsService;

  beforeEach(() => {
    article = draftArticle({});
    store = new MemoryNewsStore([article]);
    committedAtSubmission = [];
    submissions = [];

    const indexing: NewsIndexing = {
      submitNewsSlugs: async (slugs) => {
        submissions.push(slugs);
        committedAtSubmission.push(store.commits > 0);
        await Promise.resolve();
      },
    };

    service = new NewsService(store, store.transaction, comments, indexing, noTweets);
  });

  it("notifies both the old and new URLs only after the article transaction commits", async () => {
    await service.update("old-slug", { slug: "new-slug" });
    expect(submissions).toStrictEqual([["old-slug", "new-slug"]]);
    expect(committedAtSubmission).toStrictEqual([true]);
  });

  it("does not expose changes to unpublished drafts", async () => {
    article.isDraft = true;
    await service.update("old-slug", { title: "Unpublished changes" });
    expect(submissions).toStrictEqual([]);
  });

  it.each([true, false])("notifies when draft status changes to %s", async (draft) => {
    article.isDraft = !draft;
    await service.setDraftStatus("old-slug", draft);
    expect(submissions).toStrictEqual([["old-slug"]]);
    expect(committedAtSubmission).toStrictEqual([true]);
  });

  it("dates the first publication and keeps that date when republishing", async () => {
    article.isDraft = true;
    article.publishedAt = null;

    await service.setDraftStatus("old-slug", false);
    const firstPublication = article.publishedAt;
    expect(firstPublication).toBeInstanceOf(Date);

    await service.setDraftStatus("old-slug", true);
    await service.setDraftStatus("old-slug", false);
    expect(article.publishedAt).toBe(firstPublication);
  });

  it("does not notify when publishing an already published article", async () => {
    await service.setDraftStatus("old-slug", false);
    expect(submissions).toStrictEqual([]);
  });

  it("notifies after a published article is deleted", async () => {
    await service.delete("old-slug");
    expect(submissions).toStrictEqual([["old-slug"]]);
    expect(committedAtSubmission).toStrictEqual([true]);
  });

  it("does not notify when deleting a draft", async () => {
    article.isDraft = true;
    await service.delete("old-slug");
    expect(submissions).toStrictEqual([]);
  });

  it("stores match blocks in English and French bodies", async () => {
    const block = ':matches{tournament="a3c5e7f9-1b2d-4f6a-8c0e-2d4f6a8c0e33" limit="3"}';
    await service.update("old-slug", {
      content: `Bracket\n\n${block}`,
      contentFr: `Tableau\n\n${block}`,
    });
    expect(article.content).toBe(`Bracket\n\n${block}`);
    expect(article.contentFr).toBe(`Tableau\n\n${block}`);
  });

  it("rejects an invalid match block before saving", async () => {
    await expect(
      service.update("old-slug", { contentFr: 'Tableau\n\n:matches{team="falcons"}' }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(article.contentFr).toBeNull();
  });

  it("does not notify when committing fails", async () => {
    store.commitFailure = new Error("Database unavailable");
    await expect(service.update("old-slug", { title: "New title" })).rejects.toThrow(
      "Database unavailable",
    );
    expect(submissions).toStrictEqual([]);
  });
});

describe("NewsService English requirement", () => {
  let store: MemoryNewsStore;
  let article: NewsArticleRecord;
  let service: NewsService;

  beforeEach(() => {
    article = draftArticle({ content: "", isDraft: true, publishedAt: null, title: "" });
    store = new MemoryNewsStore([article]);
    store.scope.users.findById = async () =>
      await Promise.resolve({ id: "editor", userName: "Editor" });
    service = serviceOver(store);
  });

  it("creates a French-only draft with a slug from the French title", async () => {
    const created = await service.create(
      { content: "", contentFr: "Corps", title: "", titleFr: "Finale RLCS" },
      "editor",
    );

    expect(created.slug).toBe("finale-rlcs");
    expect(created.isDraft).toBe(true);
  });

  it("rejects a draft without a title in any locale", async () => {
    await expect(
      service.create({ content: "", contentFr: "Corps", title: " ", titleFr: null }, "editor"),
    ).rejects.toBeInstanceOf(InvalidInputError);
  });

  it("refuses to publish an article without the English version", async () => {
    article.titleFr = "Finale";
    article.contentFr = "Corps";

    await expect(service.setDraftStatus("old-slug", false)).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    expect(article.isDraft).toBe(true);
  });

  it("refuses to remove the English body from a published article", async () => {
    Object.assign(article, { content: "Final results", isDraft: false, title: "RLCS final" });

    await expect(service.update("old-slug", { content: " " })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
  });
});

describe("news SEO overrides", () => {
  it("serves the SEO title and description of the requested locale", async () => {
    const store = new MemoryNewsStore([
      draftArticle({
        contentFr: "Résultats finaux",
        seoDescription: "English summary",
        seoDescriptionFr: "Résumé français",
        seoTitle: "English SEO title",
        seoTitleFr: "Titre SEO français",
        titleFr: "Finale RLCS",
      }),
    ]);

    const service = serviceOver(store);

    await expect(service.findOneBySlug("old-slug", "en-US")).resolves.toMatchObject({
      seoDescription: "English summary",
      seoTitle: "English SEO title",
    });
    await expect(service.findOneBySlug("old-slug", "fr-FR")).resolves.toMatchObject({
      seoDescription: "Résumé français",
      seoTitle: "Titre SEO français",
    });
  });

  it("clears an SEO field saved as blank text", async () => {
    const article = draftArticle({ seoTitle: "Old SEO title" });
    const service = serviceOver(new MemoryNewsStore([article]));

    await service.update("old-slug", { seoDescription: "  Summary  ", seoTitle: "" });

    expect(article.seoTitle).toBeNull();
    expect(article.seoDescription).toBe("Summary");
  });
});

describe("news X post snapshots", () => {
  const tweet = ':tweet{url="https://x.com/RLEsports/status/1"}';
  let captured: (string | null | undefined)[][];
  let failure: Error | null;
  let store: MemoryNewsStore;
  let service: NewsService;

  beforeEach(() => {
    captured = [];
    failure = null;
    store = new MemoryNewsStore([draftArticle({})]);

    service = new NewsService(store, store.transaction, comments, noIndexing, {
      captureContent: async (contents) => {
        captured.push([...contents]);

        if (failure) {
          throw failure;
        }

        await Promise.resolve();
      },
    });
  });

  it("captures the posts of both bodies before saving", async () => {
    await service.update("old-slug", { content: `Results\n\n${tweet}`, contentFr: tweet });

    expect(captured).toStrictEqual([[`Results\n\n${tweet}`, tweet]]);
    expect(store.commits).toBe(1);
  });

  it("saves nothing when a post cannot be captured", async () => {
    failure = new InvalidInputError("unavailable");

    await expect(
      service.update("old-slug", { content: `Results\n\n${tweet}` }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(store.commits).toBe(0);
    expect(store.articles[0]?.content).toBe("Final results");
  });
});
