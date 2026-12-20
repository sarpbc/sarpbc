import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TweetEmbed } from "@sarpbc/utils";
import { IntegrationError } from "../../common/domain/errors/integration-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { FxTwitterTweetSource } from "../infrastructure/fxtwitter-tweet.source";
import { TweetEmbedService } from "./tweet-embed.service";
import type { TweetEmbedStore, TweetImageCopier } from "./tweet-embed.service";

const FXTWITTER_URL = "https://api.fxtwitter.com/2/status/:id";
const TWEET_ID = "2095971934320071030";
const TWEET_URL = `https://x.com/RL_Comm/status/${TWEET_ID}`;
const STORAGE = "https://cdn.sarpbc.org/news/tweets";

const status = {
  author: {
    avatar_url: "https://pbs.twimg.com/profile_images/1/comm_200x200.jpg",
    name: "Comm",
    screen_name: "RL_Comm",
  },
  created_timestamp: 1_788_208_025,
  id: TWEET_ID,
  media: {
    all: [
      {
        altText: "Retirement announcement",
        height: 800,
        type: "photo",
        url: "https://pbs.twimg.com/media/retirement.jpg?name=orig",
        width: 1200,
      },
      {
        height: 1080,
        thumbnail_url: "https://pbs.twimg.com/amplify_video_thumb/1/img/clip.jpg",
        type: "video",
        url: "https://video.twimg.com/amplify_video/1/vid/clip.mp4",
        width: 1920,
      },
    ],
  },
  text: "This marks the end of my playing career.",
};

class MemoryTweetStore implements TweetEmbedStore {
  readonly embeds = new Map<string, TweetEmbed>();

  async find(id: string) {
    return await Promise.resolve(this.embeds.get(id) ?? null);
  }

  async save(embed: TweetEmbed) {
    this.embeds.set(embed.id, embed);
    await Promise.resolve();
  }
}

describe(TweetEmbedService, () => {
  const server = setupServer();
  const copies: string[] = [];
  let store: MemoryTweetStore;
  let service: TweetEmbedService;
  let requests = 0;

  const copier: TweetImageCopier = {
    copy: async (url, name) => {
      copies.push(url);

      return await Promise.resolve(`${STORAGE}/${name}.jpg`);
    },
  };

  const serve = (respond: () => Response) => {
    server.use(
      http.get(FXTWITTER_URL, () => {
        requests += 1;

        return respond();
      }),
    );
  };

  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
  });

  beforeEach(() => {
    store = new MemoryTweetStore();
    service = new TweetEmbedService(new FxTwitterTweetSource(), copier, store);
    requests = 0;
    copies.length = 0;
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  it("rejects URLs that are not X status posts", async () => {
    await expect(service.capture("https://x.com/RL_Comm")).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    await expect(service.find("https://x.com/RL_Comm")).rejects.toBeInstanceOf(InvalidInputError);
    expect(requests).toBe(0);
  });

  it("stores a snapshot whose images point to sarpbc.org storage", async () => {
    serve(() => HttpResponse.json({ code: 200, status }));

    const embed = await service.capture(`https://twitter.com/i/web/status/${TWEET_ID}`);

    expect(embed).toStrictEqual({
      authorHandle: "RL_Comm",
      authorImageUrl: `${STORAGE}/${TWEET_ID}/avatar.jpg`,
      authorName: "Comm",
      authorUrl: "https://x.com/RL_Comm",
      id: TWEET_ID,
      media: [
        {
          alt: "Retirement announcement",
          height: 800,
          type: "photo",
          url: `${STORAGE}/${TWEET_ID}/1.jpg`,
          width: 1200,
        },
        {
          alt: "",
          height: 1080,
          type: "video",
          url: `${STORAGE}/${TWEET_ID}/2.jpg`,
          width: 1920,
        },
      ],
      postedAt: "2026-08-31T20:27:05.000Z",
      text: "This marks the end of my playing career.",
      url: TWEET_URL,
    });
    expect(copies).toStrictEqual([
      status.author.avatar_url,
      "https://pbs.twimg.com/media/retirement.jpg?name=large",
      "https://pbs.twimg.com/amplify_video_thumb/1/img/clip.jpg",
    ]);
    await expect(service.find(TWEET_URL)).resolves.toStrictEqual(embed);
  });

  it("serves stored posts without calling X again", async () => {
    serve(() => HttpResponse.json({ code: 200, status }));

    await service.capture(TWEET_URL);
    await service.capture(TWEET_URL);
    await service.find(TWEET_URL);

    expect(requests).toBe(1);
  });

  it("does not look up X for a post that was never saved", async () => {
    await expect(service.find(TWEET_URL)).rejects.toBeInstanceOf(NotFoundError);
    expect(requests).toBe(0);
  });

  it("captures each post of both article bodies once", async () => {
    serve(() => HttpResponse.json({ code: 200, status }));

    await service.captureContent([
      `Intro\n\n::tweet{url="${TWEET_URL}"}\n::`,
      `:tweet{url="https://x.com/i/web/status/${TWEET_ID}"}`,
      null,
      undefined,
    ]);

    expect(requests).toBe(1);
    expect(store.embeds.has(TWEET_ID)).toBe(true);
  });

  it("keeps text-only posts without avatar or media", async () => {
    serve(() =>
      HttpResponse.json({
        code: 200,
        status: { ...status, author: { ...status.author, avatar_url: null }, media: null },
      }),
    );

    const embed = await service.capture(TWEET_URL);

    expect(embed.authorImageUrl).toBeNull();
    expect(embed.media).toStrictEqual([]);
    expect(copies).toStrictEqual([]);
  });

  it("reports deleted posts as unavailable", async () => {
    serve(() => HttpResponse.json({ code: 404 }, { status: 404 }));

    await expect(service.capture(TWEET_URL)).rejects.toBeInstanceOf(NotFoundError);
    expect(store.embeds.size).toBe(0);
  });

  it.each([
    () => HttpResponse.json({ code: 200, status: { ...status, id: "123" } }),
    () =>
      HttpResponse.json({ code: 200, status: { ...status, media: { all: [{ type: "photo" }] } } }),
    () => HttpResponse.json({ code: 500 }, { status: 500 }),
    () => HttpResponse.error(),
  ])("rejects failing or invalid upstream responses (%#)", async (respond) => {
    serve(respond);

    await expect(service.capture(TWEET_URL)).rejects.toBeInstanceOf(IntegrationError);
    expect(store.embeds.size).toBe(0);
  });
});
