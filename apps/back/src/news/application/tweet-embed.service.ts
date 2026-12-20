import { newsTweetUrls, parseTweetUrl } from "@sarpbc/utils";
import type { ParsedTweetUrl, TweetEmbed } from "@sarpbc/utils";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";

export interface TweetSource {
  load: (parsed: ParsedTweetUrl) => Promise<TweetEmbed>;
}

export interface TweetImageCopier {
  /** Copies an X image to sarpbc.org storage under `name` and returns its public URL. */
  copy: (url: string, name: string) => Promise<string>;
}

export interface TweetEmbedStore {
  find: (id: string) => Promise<TweetEmbed | null>;
  save: (embed: TweetEmbed) => Promise<void>;
}

const tweetUrl = (url: string) => {
  const parsed = parseTweetUrl(url);

  if (!parsed) {
    throw new InvalidInputError("Paste a full X or Twitter post URL (x.com/.../status/...).");
  }

  return parsed;
};

export class TweetEmbedService {
  constructor(
    private readonly source: TweetSource,
    private readonly images: TweetImageCopier,
    private readonly store: TweetEmbedStore,
  ) {}

  async find(url: string) {
    const embed = await this.store.find(tweetUrl(url).id);

    if (!embed) {
      throw new NotFoundError("This X post has not been saved with an article yet.");
    }

    return embed;
  }

  async capture(url: string) {
    return await this.snapshot(tweetUrl(url));
  }

  async captureContent(contents: readonly (string | null | undefined)[]) {
    const posts = new Map(
      contents.flatMap((content) => newsTweetUrls(content ?? "")).map((post) => [post.id, post]),
    );

    await Promise.all([...posts.values()].map(async (post) => await this.snapshot(post)));
  }

  private async snapshot(parsed: ParsedTweetUrl) {
    const stored = await this.store.find(parsed.id);

    if (stored) {
      return stored;
    }

    const embed = await this.source.load(parsed);

    const [authorImageUrl, media] = await Promise.all([
      embed.authorImageUrl === null
        ? null
        : this.images.copy(embed.authorImageUrl, `${embed.id}/avatar`),
      Promise.all(
        embed.media.map(async (item, index) => ({
          ...item,
          url: await this.images.copy(item.url, `${embed.id}/${index + 1}`),
        })),
      ),
    ]);

    const snapshot = { ...embed, authorImageUrl, media } satisfies TweetEmbed;
    await this.store.save(snapshot);

    return snapshot;
  }
}
