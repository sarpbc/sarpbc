import { z } from "zod";
import { CONTRACT_ROLES, TRANSFER_TYPES } from "@sarpbc/types";
import type { Transfer } from "@sarpbc/types";
import { GenerationCache } from "../../../infrastructure/redis/generation-cache";
import type { RedisService } from "../../../infrastructure/redis/redis.service";
import type { ListTransfersQueryInput } from "../http/dto/list-transfers-query.dto";

const TTL_SECONDS = 60 * 60;

export interface TransferPage {
  count: number;
  transfers: Transfer[];
}

const nullableText = z.string().nullable();

const side = z.object({
  role: z.enum(CONTRACT_ROLES),
  team: z.object({
    darkModeImageUrl: nullableText,
    id: z.string(),
    imageUrl: nullableText,
    logoDarkUrl: nullableText,
    logoLightUrl: nullableText,
    name: z.string(),
    slug: z.string(),
  }),
});

const page = z.object({
  count: z.number(),
  transfers: z.array(
    z.object({
      date: z.string(),
      from: side.nullable(),
      id: z.string(),
      player: z.object({
        id: z.string(),
        imageUrl: nullableText,
        name: z.string(),
        nationality: nullableText,
        slug: z.string(),
      }),
      sourceUrl: nullableText,
      to: side.nullable(),
      type: z.enum(TRANSFER_TYPES),
    }),
  ),
}) satisfies z.ZodType<TransferPage>;

const isLatest = ({ offset, player, type, from, to }: ListTransfersQueryInput) =>
  offset === 0 &&
  player === undefined &&
  type === undefined &&
  from === undefined &&
  to === undefined;

export class CachedTransfersRead {
  private readonly cache: GenerationCache<TransferPage>;

  constructor(redis: Pick<RedisService, "get" | "set">) {
    this.cache = new GenerationCache(redis, {
      name: "transfers",
      schema: page,
      ttlSeconds: TTL_SECONDS,
    });
  }

  async page(query: ListTransfersQueryInput, search: () => Promise<TransferPage>) {
    return isLatest(query)
      ? await this.cache.read(
          JSON.stringify([query.team ?? null, query.roles ?? null, query.limit]),
          search,
        )
      : await search();
  }

  async invalidate() {
    await this.cache.invalidate();
  }
}
