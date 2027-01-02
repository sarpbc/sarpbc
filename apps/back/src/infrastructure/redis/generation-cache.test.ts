import { describe, expect, it } from "vitest";
import { z } from "zod";
import { memoryRedis } from "../../tournament/infrastructure/cache/memory-redis.test-utils";
import { GenerationCache } from "./generation-cache";

const schema = z.object({ value: z.number() });

const setup = () => {
  const redis = memoryRedis();
  const cache = new GenerationCache(redis, { name: "top", schema, ttlSeconds: 3600 });
  let computed = 0;

  const compute = async () => {
    computed += 1;

    return { value: computed };
  };

  return { cache, compute, computed: () => computed, redis };
};

describe(GenerationCache, () => {
  it("computes a variant once and serves it from the cache afterwards", async () => {
    const { cache, compute, computed, redis } = setup();

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });
    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });

    expect(computed()).toBe(1);
    expect(redis.writes).toStrictEqual([
      { key: "top:initial:world", ttl: 3600, value: JSON.stringify({ value: 1 }) },
    ]);
  });

  it("keeps variants apart", async () => {
    const { cache, compute } = setup();

    await cache.read("world", compute);

    await expect(cache.read("eu", compute)).resolves.toStrictEqual({ value: 2 });
  });

  it("shares one computation between concurrent readers", async () => {
    const { cache, compute, computed } = setup();

    await Promise.all([cache.read("world", compute), cache.read("world", compute)]);

    expect(computed()).toBe(1);
  });

  it("follows a generation owned elsewhere", async () => {
    const redis = memoryRedis();
    const content = { version: "v1" };
    let computed = 0;

    const cache = new GenerationCache(redis, {
      generation: async () => content.version,
      name: "top",
      schema,
      ttlSeconds: 3600,
    });

    const compute = async () => {
      computed += 1;

      return { value: computed };
    };

    await cache.read("world", compute);
    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });

    content.version = "v2";

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 2 });
    expect(redis.writes.map(({ key }) => key)).toStrictEqual(["top:v1:world", "top:v2:world"]);
  });

  it("recomputes every variant after an invalidation", async () => {
    const { cache, compute } = setup();

    await cache.read("world", compute);
    await cache.read("eu", compute);
    await cache.invalidate();

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 3 });
    await expect(cache.read("eu", compute)).resolves.toStrictEqual({ value: 4 });
  });

  it("does not serve a value computed before an invalidation", async () => {
    const { cache, redis } = setup();
    const computing = Promise.withResolvers<{ value: number }>();
    const started = Promise.withResolvers<true>();

    const slow = cache.read("world", async () => {
      started.resolve(true);

      return await computing.promise;
    });

    await started.promise;
    await cache.invalidate();
    computing.resolve({ value: 1 });
    await slow;

    await expect(cache.read("world", async () => ({ value: 2 }))).resolves.toStrictEqual({
      value: 2,
    });
    expect(redis.entries.get("top:initial:world")).toBe(JSON.stringify({ value: 1 }));
  });

  it("recomputes when the cached value no longer matches the schema", async () => {
    const { cache, compute, redis } = setup();

    redis.entries.set("top:initial:world", JSON.stringify({ value: "old" }));

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });
  });

  it("computes without the cache when Redis cannot be read", async () => {
    const { cache, compute, computed, redis } = setup();

    redis.failReads(new Error("redis down"));

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });
    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 2 });
    expect(computed()).toBe(2);
  });

  it("returns the computed value and keeps the write when Redis cannot be written", async () => {
    const { cache, compute, redis } = setup();

    redis.failWrites(new Error("redis down"));

    await expect(cache.read("world", compute)).resolves.toStrictEqual({ value: 1 });
    await expect(cache.invalidate()).resolves.toBeUndefined();
  });
});
