import { describe, expect, it } from "vitest";
import type { RecordBook, RecordVenue } from "@sarpbc/types";
import { memoryRedis } from "../../../tournament/infrastructure/cache/memory-redis.test-utils";
import { CachedRecordBookRead } from "./cached-record-book.read";

const team = {
  darkModeImageUrl: null,
  imageUrl: null,
  logoDarkUrl: null,
  logoLightUrl: null,
  name: "Vitality",
  slug: "vitality",
};

const bookOf = (venue: RecordVenue | null): RecordBook => ({
  playerTitles: [{ player: { name: "zen", slug: "zen" }, rank: 1, titles: 4 }],
  teamTitles: [{ rank: 1, team, titles: 6 }],
  venue,
  winStreaks: [{ from: "2025-01-10", rank: 1, series: 12, team, to: "2025-04-02" }],
  youngestChampions: [
    {
      age: { days: 20, years: 16 },
      date: "2023-08-13",
      player: { name: "zen", slug: "zen" },
      rank: 1,
      stage: { event: { name: "RLCS 2023", slug: "rlcs-2023" }, name: "Worlds", slug: "worlds" },
    },
  ],
});

const countingRecords = (results: (() => Promise<RecordBook>)[] = []) => {
  const venues: (RecordVenue | null)[] = [];

  return {
    book: async (venue: RecordVenue | null) => {
      venues.push(venue);

      return await (results.shift() ?? (async () => bookOf(venue)))();
    },
    venues,
  };
};

describe(CachedRecordBookRead, () => {
  it("computes the book once for concurrent requests and serves it from Redis after", async () => {
    const source = countingRecords();
    const redis = memoryRedis();
    const read = new CachedRecordBookRead(source, redis);

    await Promise.all(Array.from({ length: 20 }, async () => await read.book(null)));
    await expect(read.book(null)).resolves.toStrictEqual(bookOf(null));

    expect(source.venues).toStrictEqual([null]);
    expect(redis.writes).toStrictEqual([
      { key: "record-book:all", ttl: 300, value: JSON.stringify(bookOf(null)) },
    ]);
  });

  it("caches each venue under its own key", async () => {
    const source = countingRecords();
    const redis = memoryRedis();
    const read = new CachedRecordBookRead(source, redis);

    await expect(read.book("lan")).resolves.toStrictEqual(bookOf("lan"));
    await expect(read.book("online")).resolves.toStrictEqual(bookOf("online"));
    await expect(read.book("lan")).resolves.toStrictEqual(bookOf("lan"));

    expect(source.venues).toStrictEqual(["lan", "online"]);
    expect(redis.writes.map(({ key }) => key)).toStrictEqual([
      "record-book:lan",
      "record-book:online",
    ]);
  });

  it("falls back to the database when Redis fails", async () => {
    const source = countingRecords();
    const redis = memoryRedis();

    redis.failReads(new Error("down"));
    redis.failWrites(new Error("down"));

    const read = new CachedRecordBookRead(source, redis);

    await expect(read.book(null)).resolves.toStrictEqual(bookOf(null));
    await expect(read.book(null)).resolves.toStrictEqual(bookOf(null));
    expect(source.venues).toStrictEqual([null, null]);
  });

  it("recomputes when the cached value no longer matches the response shape", async () => {
    const source = countingRecords();
    const redis = memoryRedis();

    redis.entries.set("record-book:all", JSON.stringify({ teamTitles: "stale" }));

    await expect(new CachedRecordBookRead(source, redis).book(null)).resolves.toStrictEqual(
      bookOf(null),
    );
    expect(source.venues).toStrictEqual([null]);
  });

  it("lets the next request retry after a failed computation", async () => {
    const source = countingRecords([async () => await Promise.reject(new Error("db down"))]);
    const read = new CachedRecordBookRead(source, memoryRedis());

    await expect(read.book(null)).rejects.toThrow("db down");
    await expect(read.book(null)).resolves.toStrictEqual(bookOf(null));
  });
});
