import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { IntegrationError } from "../../../common/domain/errors/integration-error";
import type { BallchasingSource, ReplayPlayerStats } from "../../application/ports";
import { BALLCHASING_HOST } from "../../domain/ballchasing-ref";
import { nonBlank } from "../../../common/domain/text";
import type { ReplaySummary, Side } from "../../domain/replay-matching";

export const BALLCHASING_API_URL = `https://${BALLCHASING_HOST}/api`;

type Endpoint = "list" | "group" | "replay";

const INTERVAL_MS = 500;
const TIMEOUT_MS = 30_000;
const PAGE_SIZE = 200;
const MAX_RATE_LIMIT_RETRIES = 5;
const FIRST_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30_000;

const team = z.object({
  goals: z.number().int().nonnegative().optional(),
  name: z.string().optional(),
  players: z.array(z.object({ name: z.string().optional() })).optional(),
});

const replayList = z.object({
  list: z.array(
    z.object({
      blue: team.optional(),
      date: z.string().optional(),
      date_has_tz: z.boolean().optional(),
      id: z.string(),
      orange: team.optional(),
      replay_title: z.string().optional(),
      rocket_league_id: z.string().optional(),
    }),
  ),
  next: z.string().optional(),
});

const groupList = z.object({
  list: z.array(z.object({ id: z.string() })),
  next: z.string().optional(),
});

const replayStatus = z.object({ status: z.string() });

// WARNING: Ballchasing omits zero counts inside a stats object, but a missing stats object must not become zeros.
const count = z.number().int().nonnegative().default(0);

const stat = z.union([z.string(), z.number(), z.boolean(), z.null()]);

const detailSide = z.object({
  players: z
    .array(
      z.object({
        end_time: z.number().nonnegative().optional(),
        id: z.object({ id: z.string(), platform: z.string() }).optional(),
        name: z.string().default(""),
        start_time: z.number().nonnegative().optional(),
        stats: z
          .object({
            core: z
              .object({ assists: count, goals: count, saves: count, shots: count })
              .catchall(stat),
            demo: z.object({ inflicted: count }).catchall(stat),
          })
          .catchall(z.record(z.string(), stat)),
      }),
    )
    .default([]),
  stats: z.object({ core: z.object({ goals: count }) }),
});

const replayDetail = z.object({
  blue: detailSide,
  date: z.string().optional(),
  date_has_timezone: z.boolean().optional(),
  orange: detailSide,
  rocket_league_id: z.string().optional(),
});

type ListedReplay = z.infer<typeof replayList>["list"][number];

const toTeam = (side: z.infer<typeof team> | undefined) => ({
  goals: side?.goals ?? 0,
  name: nonBlank(side?.name) ?? null,
  playerNames: (side?.players ?? []).flatMap((player) => nonBlank(player.name) ?? []),
});

const playedAt = (raw: string | undefined, hasTimezone: boolean | undefined) => {
  if (raw === undefined || raw === "") {
    return null;
  }

  // WARNING: without a timezone Ballchasing gives the uploader wall clock; reading it as UTC keeps the order.
  const value = hasTimezone === true ? raw : `${raw.replace(/(?:Z|[+-]\d\d:\d\d)$/u, "")}Z`;
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const toSummary = (replay: ListedReplay) => ({
  blue: toTeam(replay.blue),
  id: replay.id,
  orange: toTeam(replay.orange),
  playedAt: playedAt(replay.date, replay.date_has_tz),
  playedAtHasTimezone: replay.date_has_tz === true,
  rocketLeagueId: replay.rocket_league_id ?? null,
  title: replay.replay_title ?? replay.id,
});

const secondsPlayed = (start: number | undefined, end: number | undefined) =>
  start === undefined || end === undefined || end <= start ? null : end - start;

const toPlayers = (side: Side, detail: z.infer<typeof detailSide>) =>
  detail.players.map(
    ({ name, id, stats, start_time: start, end_time: end }) =>
      ({
        assists: stats.core.assists,
        ballchasingStats: stats,
        demolitions: stats.demo.inflicted,
        goals: stats.core.goals,
        name,
        platform: id?.platform ?? "unknown",
        platformId: id?.id === undefined || id.id === "" ? null : id.id,
        saves: stats.core.saves,
        secondsPlayed: secondsPlayed(start, end),
        shots: stats.core.shots,
        side,
      }) satisfies ReplayPlayerStats,
  );

interface Clock {
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

const SYSTEM_CLOCK: Clock = {
  now: Date.now,
  sleep: async (ms) => {
    await delay(ms);
  },
};

export class BallchasingClient implements BallchasingSource {
  private readonly nextSlot = new Map<Endpoint, number>();

  constructor(
    private readonly apiKey: string,
    private readonly clock = SYSTEM_CLOCK,
  ) {}

  async groupReplays(groupId: string) {
    await this.request("group", `${BALLCHASING_API_URL}/groups/${encodeURIComponent(groupId)}`);
    const replays = new Map<string, ReplaySummary>();
    const visited = new Set<string>();

    // WARNING: one group at a time; every call spends the endpoint rate-limit slot.
    const crawl: (queue: readonly string[]) => Promise<void> = async (queue) => {
      const [group, ...rest] = queue;

      if (group === undefined) {
        return;
      }

      if (visited.has(group)) {
        await crawl(rest);

        return;
      }

      visited.add(group);

      for (const replay of await this.pages(replayList, "replays", group)) {
        replays.set(replay.id, toSummary(replay));
      }

      const children = await this.pages(groupList, "groups", group);
      await crawl([...rest, ...children.map((child) => child.id)]);
    };

    await crawl([groupId]);

    return [...replays.values()];
  }

  async replayStats(replayId: string) {
    const response = await this.request(
      "replay",
      `${BALLCHASING_API_URL}/replays/${encodeURIComponent(replayId)}`,
    );

    const body: unknown = await response.json();
    const status = replayStatus.safeParse(body);

    if (status.success && status.data.status !== "ok") {
      return null;
    }

    const detail = replayDetail.safeParse(body);

    if (!status.success || !detail.success) {
      throw new IntegrationError("Ballchasing returned incomplete stats for a replay.");
    }

    return {
      blueGoals: detail.data.blue.stats.core.goals,
      orangeGoals: detail.data.orange.stats.core.goals,
      playedAt: playedAt(detail.data.date, detail.data.date_has_timezone),
      players: [...toPlayers("blue", detail.data.blue), ...toPlayers("orange", detail.data.orange)],
      rocketLeagueId: detail.data.rocket_league_id ?? null,
    };
  }

  private async pages<T extends typeof replayList | typeof groupList>(
    schema: T,
    resource: "replays" | "groups",
    group: string,
  ) {
    const first = new URL(`${BALLCHASING_API_URL}/${resource}`);
    first.searchParams.set("group", group);
    first.searchParams.set("count", String(PAGE_SIZE));

    const readFrom: (url: string) => Promise<z.infer<T>["list"]> = async (url) => {
      const response = await this.request("list", url);
      const page = schema.safeParse(await response.json());

      if (!page.success) {
        throw new IntegrationError("Ballchasing returned an unexpected response. Try again later.");
      }

      const { next } = page.data;

      if (next === undefined || next === "") {
        return page.data.list;
      }

      // WARNING: the API key travels with every request, so never follow a link off the API host.
      if (!next.startsWith(`${BALLCHASING_API_URL}/`)) {
        throw new IntegrationError("Ballchasing returned an unexpected response. Try again later.");
      }

      return [...page.data.list, ...(await readFrom(next))];
    };

    return await readFrom(first.toString());
  }

  private async request(endpoint: Endpoint, url: string, attempt = 0) {
    await this.waitForSlot(endpoint);
    let response: Response;

    try {
      response = await fetch(url, {
        headers: { Authorization: this.apiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new IntegrationError("Ballchasing could not be reached. Try again later.");
    }

    if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      // WARNING: Ballchasing has answered 429 with `retry-after: 0`, so 0 cannot mean retry now.
      const retryAfter = Number(response.headers.get("retry-after"));
      await this.clock.sleep(
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(FIRST_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS),
      );

      const retried: Response = await this.request(endpoint, url, attempt + 1);

      return retried;
    }

    if (response.ok) {
      return response;
    }

    throw this.failure(response.status, url);
  }

  private async waitForSlot(endpoint: Endpoint) {
    const now = this.clock.now();
    const slot = Math.max(now, this.nextSlot.get(endpoint) ?? 0);
    this.nextSlot.set(endpoint, slot + INTERVAL_MS);

    if (slot > now) {
      await this.clock.sleep(slot - now);
    }
  }

  private failure(status: number, url: string) {
    if (status === 401 || status === 403) {
      return new IntegrationError("Ballchasing rejected the API key. Check BALLCHASING_API_KEY.");
    }

    if (status === 404) {
      return new IntegrationError(
        url.includes("/groups/")
          ? "This Ballchasing group does not exist or is private. Check the link and its visibility."
          : "A Ballchasing replay is no longer available.",
      );
    }

    if (status === 429) {
      return new IntegrationError(
        "Ballchasing rate limit reached. Wait an hour or use a key with a higher patron tier, then run the import again.",
      );
    }

    return new IntegrationError(`Ballchasing answered with status ${status}. Try again later.`);
  }
}
