import { log } from "evlog";
import { z } from "zod";
import { RECORD_VENUES } from "@sarpbc/types";
import type { RecordBook, RecordVenue } from "@sarpbc/types";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { RecordBookService } from "../../application/record-book.service";

const TTL_SECONDS = 300;

const keyOf = (venue: RecordVenue | null) => `record-book:${venue ?? "all"}`;

const nullableText = z.string().nullable();

const team = z.object({
  darkModeImageUrl: nullableText,
  imageUrl: nullableText,
  logoDarkUrl: nullableText,
  logoLightUrl: nullableText,
  name: z.string(),
  slug: z.string(),
});

const player = z.object({ name: z.string(), slug: z.string() });

const book = z.object({
  playerTitles: z.array(z.object({ player, rank: z.number(), titles: z.number() })),
  teamTitles: z.array(z.object({ rank: z.number(), team, titles: z.number() })),
  venue: z.enum(RECORD_VENUES).nullable(),
  winStreaks: z.array(
    z.object({
      from: z.string(),
      rank: z.number(),
      series: z.number(),
      team,
      to: z.string(),
    }),
  ),
  youngestChampions: z.array(
    z.object({
      age: z.object({ days: z.number(), years: z.number() }),
      date: z.string(),
      player,
      rank: z.number(),
      stage: z.object({
        event: z.object({ name: z.string(), slug: z.string() }),
        name: z.string(),
        slug: z.string(),
      }),
    }),
  ),
}) satisfies z.ZodType<RecordBook>;

const diagnose = (key: string, operation: string, error: Error) => {
  log.warn({
    component: "CachedRecordBookRead",
    error,
    key,
    message: "Optional record book cache failed",
    operation,
  });
};

export class CachedRecordBookRead {
  private readonly pending = new Map<string, Promise<RecordBook>>();

  constructor(
    private readonly records: Pick<RecordBookService, "book">,
    private readonly redis: Pick<RedisService, "get" | "set">,
  ) {}

  async book(venue: RecordVenue | null) {
    const key = keyOf(venue);
    let pending = this.pending.get(key);

    if (!pending) {
      pending = this.load(key, venue).finally(() => {
        this.pending.delete(key);
      });
      this.pending.set(key, pending);
    }

    return (await pending) satisfies RecordBook;
  }

  private async load(key: string, venue: RecordVenue | null) {
    const cached = await this.readCached(key);

    if (cached) {
      return cached satisfies RecordBook;
    }

    const records = await this.records.book(venue);

    try {
      await this.redis.set(key, JSON.stringify(records), TTL_SECONDS);
    } catch (error) {
      diagnose(key, "write", error instanceof Error ? error : new Error(String(error)));
    }

    return records satisfies RecordBook;
  }

  private async readCached(key: string) {
    try {
      const cached = await this.redis.get(key);

      if (cached === null) {
        return null;
      }

      const result = book.safeParse(JSON.parse(cached));

      if (!result.success) {
        diagnose(key, "decode", result.error);

        return null;
      }

      return result.data satisfies RecordBook;
    } catch (error) {
      diagnose(key, "read", error instanceof Error ? error : new Error(String(error)));

      return null;
    }
  }
}
