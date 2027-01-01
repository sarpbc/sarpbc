import { describe, expect, it } from "vitest";
import { memoryRedis } from "../../../tournament/infrastructure/cache/memory-redis.test-utils";
import { CachedTransfersRead } from "./cached-transfers.read";
import type { TransferPage } from "./cached-transfers.read";

const team = {
  darkModeImageUrl: null,
  id: "team-kc",
  imageUrl: null,
  logoDarkUrl: null,
  logoLightUrl: null,
  name: "Karmine Corp",
  slug: "karmine-corp",
};

const pageOf = (count: number): TransferPage => ({
  count,
  transfers: [
    {
      date: "2025-06-01",
      from: null,
      id: "transfer-1",
      player: { id: "zen", imageUrl: null, name: "zen", nationality: "FR", slug: "zen" },
      sourceUrl: null,
      to: { role: "active", team },
      type: "arrival",
    },
  ],
});

const setup = () => {
  const cache = new CachedTransfersRead(memoryRedis());
  let searches = 0;

  const search = async () => {
    searches += 1;

    return pageOf(searches);
  };

  return { cache, search, searches: () => searches };
};

const latest = { limit: 5, offset: 0 };

describe(CachedTransfersRead, () => {
  it("serves the latest transfers from the cache", async () => {
    const { cache, search, searches } = setup();

    await cache.page(latest, search);

    await expect(cache.page(latest, search)).resolves.toStrictEqual(pageOf(1));
    expect(searches()).toBe(1);
  });

  it("keeps the latest transfers of a team and of a role apart", async () => {
    const { cache, search } = setup();

    await cache.page(latest, search);

    await expect(cache.page({ ...latest, team: "karmine-corp" }, search)).resolves.toStrictEqual(
      pageOf(2),
    );
    await expect(cache.page({ ...latest, roles: ["coach"] }, search)).resolves.toStrictEqual(
      pageOf(3),
    );
  });

  it.each([
    { offset: 5 },
    { player: "zen" },
    { type: "arrival" as const },
    { from: "2025-01-01" },
    { to: "2025-12-31" },
  ])("searches every time for %o", async (filter) => {
    const { cache, search, searches } = setup();

    await cache.page({ ...latest, ...filter }, search);
    await cache.page({ ...latest, ...filter }, search);

    expect(searches()).toBe(2);
  });

  it("searches again after an invalidation", async () => {
    const { cache, search } = setup();

    await cache.page(latest, search);
    await cache.invalidate();

    await expect(cache.page(latest, search)).resolves.toStrictEqual(pageOf(2));
  });
});
