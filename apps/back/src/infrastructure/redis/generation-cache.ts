import { randomUUID } from "node:crypto";
import { log } from "evlog";
import type { z } from "zod";
import type { RedisService } from "./redis.service";

const GENERATION_TTL_SECONDS = 7 * 24 * 60 * 60;

interface GenerationCacheOptions<T> {
  name: string;
  schema: z.ZodType<T>;
  ttlSeconds: number;
  generation?: () => Promise<string>;
}

export class GenerationCache<T> {
  private readonly pending = new Map<string, Promise<T>>();

  constructor(
    private readonly redis: Pick<RedisService, "get" | "set">,
    private readonly options: GenerationCacheOptions<T>,
  ) {}

  async read(variant: string, compute: () => Promise<T>) {
    const key = await this.keyOf(variant);

    if (key === null) {
      return await compute();
    }

    let pending = this.pending.get(key);

    if (!pending) {
      pending = this.load(key, compute).finally(() => {
        this.pending.delete(key);
      });
      this.pending.set(key, pending);
    }

    return await pending;
  }

  async invalidate() {
    try {
      await this.redis.set(this.generationKey(), randomUUID(), GENERATION_TTL_SECONDS);
    } catch (error) {
      this.diagnose(
        this.generationKey(),
        "invalidate",
        error instanceof Error ? error : new Error(String(error)),
      );
    }
  }

  private generationKey() {
    return `${this.options.name}:generation`;
  }

  private async keyOf(variant: string) {
    try {
      const generation = this.options.generation
        ? await this.options.generation()
        : ((await this.redis.get(this.generationKey())) ?? "initial");

      return `${this.options.name}:${generation}:${variant}`;
    } catch (error) {
      this.diagnose(
        this.generationKey(),
        "read",
        error instanceof Error ? error : new Error(String(error)),
      );

      return null;
    }
  }

  private async load(key: string, compute: () => Promise<T>) {
    const cached = await this.readCached(key);

    if (cached !== null) {
      return cached.value;
    }

    const value = await compute();

    try {
      await this.redis.set(key, JSON.stringify(value), this.options.ttlSeconds);
    } catch (error) {
      this.diagnose(key, "write", error instanceof Error ? error : new Error(String(error)));
    }

    return value;
  }

  private async readCached(key: string) {
    try {
      const cached = await this.redis.get(key);

      if (cached === null) {
        return null;
      }

      const result = this.options.schema.safeParse(JSON.parse(cached));

      if (!result.success) {
        this.diagnose(key, "decode", result.error);

        return null;
      }

      return { value: result.data };
    } catch (error) {
      this.diagnose(key, "read", error instanceof Error ? error : new Error(String(error)));

      return null;
    }
  }

  private diagnose(key: string, operation: string, error: Error) {
    log.warn({
      component: GenerationCache.name,
      error,
      key,
      message: `Optional ${this.options.name} cache failed`,
      operation,
    });
  }
}
