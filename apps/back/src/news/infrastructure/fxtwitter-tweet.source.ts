import { z } from "zod";
import type { ParsedTweetUrl, TweetEmbed } from "@sarpbc/utils";
import { IntegrationError } from "../../common/domain/errors/integration-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import type { TweetSource } from "../application/tweet-embed.service";

const FXTWITTER_STATUS_URL = "https://api.fxtwitter.com/2/status/";
const FETCH_TIMEOUT_MS = 8000;
const twimgUrl = z.url().startsWith("https://pbs.twimg.com/");
const dimension = z.number().int().positive();

const mediaSchema = z.discriminatedUnion("type", [
  z.object({
    altText: z.string().optional(),
    height: dimension,
    type: z.literal("photo"),
    url: twimgUrl,
    width: dimension,
  }),
  z.object({
    height: dimension,
    thumbnail_url: twimgUrl,
    type: z.enum(["video", "gif"]),
    width: dimension,
  }),
]);

const responseSchema = z.object({
  status: z.object({
    author: z.object({
      avatar_url: twimgUrl.nullish().catch(null),
      name: z.string(),
      screen_name: z.string().regex(/^[A-Za-z0-9_]{1,15}$/u),
    }),
    created_timestamp: z.number().int().positive(),
    id: z.string(),
    media: z.object({ all: z.array(mediaSchema).default([]) }).nullish(),
    text: z.string(),
  }),
});

const unavailable = (url: string) =>
  new IntegrationError(`Could not load ${url} from X. Try again in a moment.`);

const largePhoto = (url: string) => {
  const photo = new URL(url);
  photo.search = "?name=large";

  return photo.href;
};

export class FxTwitterTweetSource implements TweetSource {
  async load(parsed: ParsedTweetUrl) {
    const statusUrl = new URL(BigInt(parsed.id).toString(), FXTWITTER_STATUS_URL);
    let response: Response;
    let payload: unknown;

    try {
      response = await fetch(statusUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      payload = response.ok ? await response.json() : null;
    } catch {
      throw unavailable(parsed.url);
    }

    if (response.status === 404) {
      throw new NotFoundError(
        `${parsed.url} is unavailable on X. Remove it, or link to it in the text.`,
      );
    }

    const result = responseSchema.safeParse(payload);

    if (!response.ok || !result.success || result.data.status.id !== parsed.id) {
      throw unavailable(parsed.url);
    }

    const { author, created_timestamp, media, text } = result.data.status;

    return {
      authorHandle: author.screen_name,
      authorImageUrl: author.avatar_url ?? null,
      authorName: author.name,
      authorUrl: `https://x.com/${author.screen_name}`,
      id: parsed.id,
      media: (media?.all ?? []).map((item) =>
        item.type === "photo"
          ? {
              alt: item.altText ?? "",
              height: item.height,
              type: item.type,
              url: largePhoto(item.url),
              width: item.width,
            }
          : {
              alt: "",
              height: item.height,
              type: item.type === "gif" ? ("animated_gif" as const) : item.type,
              url: item.thumbnail_url,
              width: item.width,
            },
      ),
      postedAt: new Date(created_timestamp * 1000).toISOString(),
      text: text.trim(),
      url: `https://x.com/${author.screen_name}/status/${parsed.id}`,
    } satisfies TweetEmbed;
  }
}
