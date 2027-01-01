import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import { BadRequestException } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import request from "supertest";
import { z } from "zod";
import type { MatchGameStats } from "@sarpbc/types";
import { UserService } from "../src/user/application/user.service";
import { PostHogService } from "../src/infrastructure/telemetry/posthog.service";
import { NewsController } from "../src/news/infrastructure/http/news.controller";
import { NewsService } from "../src/news/application/news.service";
import { TweetEmbedService } from "../src/news/application/tweet-embed.service";
import type { TweetSource } from "../src/news/application/tweet-embed.service";
import type { TweetEmbed } from "@sarpbc/utils";
import { ReplyService } from "../src/reply/application/reply.service";
import { MatchController } from "../src/tournament/infrastructure/http/match.controller";
import type { GameStatsStore } from "../src/match-stats/application/ports";
import { GAME_STATS_STORE } from "../src/match-stats/infrastructure/game-stats.tokens";
import { MatchService } from "../src/tournament/application/match/match.service";
import { MatchLineupService } from "../src/tournament/application/match/match-lineup.service";
import { TransferController } from "../src/roster/infrastructure/http/transfer.controller";
import { TransferService } from "../src/roster/application/transfer.service";
import { CachedTransfersRead } from "../src/roster/infrastructure/cache/cached-transfers.read";
import { TeamService } from "../src/roster/application/team.service";
import { PlayerService } from "../src/roster/application/player.service";
import { AllExceptionsFilter } from "../src/common/infrastructure/http/filters/all-exceptions.filter";
import { IntegrationError } from "../src/common/domain/errors/integration-error";
import { NotFoundError } from "../src/common/domain/errors/not-found-error";
import { configureApp } from "../src/configure-app";
import { League } from "../src/tournament/domain/league";
import { Match } from "../src/tournament/domain/match";
import { TournamentParticipant } from "../src/tournament/domain/tournament-participant";
import { Team } from "../src/roster/domain/team";
import { User } from "../src/user/domain/user";
import { sessionAuth } from "./doubles";

describe("API smoke (e2e)", () => {
  let app: NestFastifyApplication;
  const user = Object.assign(new User("fan@sarpbc.org", "fan"), { id: "user-1" });

  const userService = { findById: async () => user };

  const newsService = {
    findAllPublishedArticle: async () => ({
      data: [
        {
          commentCount: 0,
          createdAt: new Date("2026-06-01T00:00:00.000Z"),
          excerpt: "Hello world",
          id: "n1",
          imageUrl: null,
          slug: "hello",
          title: "Hello",
          type: "article",
        },
      ],
      limit: 25,
      page: 0,
      total: 1,
    }),
    findPublishedShortsByWeek: async (week: string) => {
      if (week === "2026-W99") {
        throw new BadRequestException("Week must be an ISO week id (e.g. 2026-W36).");
      }

      return {
        end: new Date("2026-09-07T00:00:00.000Z"),
        items: [],
        start: new Date("2026-08-31T00:00:00.000Z"),
        week,
      };
    },
  };

  const STORED_TWEET_ID = "2095971934320071030";

  const storedTweet: TweetEmbed = {
    authorHandle: "RL_Comm",
    authorImageUrl: "https://cdn.sarpbc.org/news/tweets/2095971934320071030/avatar.jpg",
    authorName: "Comm",
    authorUrl: "https://x.com/RL_Comm",
    id: STORED_TWEET_ID,
    media: [],
    postedAt: "2026-08-31T20:27:05.000Z",
    text: "This marks the end of my playing career.",
    url: `https://x.com/RL_Comm/status/${STORED_TWEET_ID}`,
  };

  const tweetSource: TweetSource = {
    load: async () => {
      throw new IntegrationError("Public reads must never call X.");
    },
  };

  vi.spyOn(tweetSource, "load");

  const tweetEmbeds = new TweetEmbedService(
    tweetSource,
    { copy: async () => await Promise.reject(new Error("Public reads copy no image.")) },
    {
      find: async (id) => await Promise.resolve(id === STORED_TWEET_ID ? storedTweet : null),
      save: async () => {},
    },
  );

  const MISSING_MATCH_ID = "11111111-1111-4111-8111-111111111111";

  const grandFinal = Object.assign(new Match(), {
    name: "Grand Final: Karmine Corp vs Team Falcons",
    participants: ["Karmine Corp", "Team Falcons"].map((name) =>
      Object.assign(new TournamentParticipant(), { team: Object.assign(new Team(), { name }) }),
    ),
    publicId: 7250,
    tournament: {
      beginAt: null,
      event: { id: "event", name: "RLCS Major Paris 2026", slug: "rlcs-major-paris-2026" },
      eventStreams: [],
      league: Object.assign(new League(), { name: "RLCS Major" }),
      name: "Playoffs",
      slug: "playoffs",
      streams: [],
    },
  });

  const BLOCK_TEAM_ID = "c9e1a3b5-7d9f-4b1d-a3c5-e7f9b1d3f544";

  const matchService: Pick<MatchService, "findBlocks" | "findContext" | "findDetail"> = {
    findBlocks: async (blocks) =>
      blocks.map((block) => {
        if (block.kind === "match") {
          return block.id === grandFinal.id ? [grandFinal] : [];
        }

        return block.kind === "team" && block.id === BLOCK_TEAM_ID
          ? Array.from({ length: block.limit }, () => grandFinal)
          : [];
      }),
    findContext: async () => ({ headToHead: null, teamForms: {} }),
    findDetail: async (ref) => {
      const found =
        ref.kind === "publicId" ? ref.value === grandFinal.publicId : ref.value === grandFinal.id;

      if (!found) {
        throw new NotFoundError("This match could not be found.");
      }

      return grandFinal;
    },
  };

  const games: MatchGameStats[] = [
    {
      ballchasingIds: ["replay-1"],
      number: 1,
      playedAt: "2026-06-01T18:05:00.000Z",
      teams: [
        {
          goals: 2,
          participantId: "p1",
          players: [
            {
              assists: 0,
              demolitions: 1,
              goals: 2,
              name: "Vatira",
              player: null,
              rating: null,
              saves: 1,
              secondsPlayed: null,
              shots: 3,
            },
          ],
        },
      ],
    },
  ];

  const matchGames: Pick<GameStatsStore, "byMatch"> = {
    byMatch: async (matchId) => (matchId === grandFinal.id ? games : []),
  };

  const transferService: Pick<TransferService, "findAndCount"> = {
    findAndCount: async () => [[], 0],
  };

  vi.spyOn(transferService, "findAndCount");

  const uncachedTransfers: Pick<CachedTransfersRead, "page"> = {
    page: async (_query, search) => await search(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [NewsController, MatchController, TransferController],
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ limit: 1000, name: "default", ttl: 60_000 }],
        }),
      ],
      providers: [
        sessionAuth([]),
        { provide: UserService, useValue: userService },
        {
          provide: PostHogService,
          useValue: {
            capture: vi.fn<PostHogService["capture"]>(),
            flush: async () => {},
          },
        },
        { provide: NewsService, useValue: newsService },
        { provide: TweetEmbedService, useValue: tweetEmbeds },
        {
          provide: ReplyService,
          useValue: {
            countByTargetIds: async () => new Map([[grandFinal.id, 2]]),
          },
        },
        { provide: MatchService, useValue: matchService },
        {
          provide: MatchLineupService,
          useValue: { forMatch: async () => [] },
        },
        { provide: GAME_STATS_STORE, useValue: matchGames },
        { provide: TransferService, useValue: transferService },
        { provide: CachedTransfersRead, useValue: uncachedTransfers },
        { provide: TeamService, useValue: { findBySlug: vi.fn<TeamService["findBySlug"]>() } },
        { provide: PlayerService, useValue: { findBySlug: vi.fn<PlayerService["findBySlug"]>() } },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await configureApp(app, []);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists published news", async () => {
    const response = await request(app.getHttpServer()).get("/news").expect(200);
    expect(response.body).toHaveProperty("data[0].title", "Hello");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it.each([
    ["/news?foo=bar", 400],
    ["/news?type=short", 200],
    ["/news?type=brief", 400],
    ["/news/weeks/2026-W36", 200],
    ["/news/weeks/2026-W99", 400],
    ["/news/embed/tweet", 400],
    ["/news/embed/tweet?url=https%3A%2F%2Fx.com%2FRL_Comm", 400],
  ])("answers GET %s with %i", async (path, status) => {
    const response = await request(app.getHttpServer()).get(path);

    expect(response.status).toBe(status);
  });

  const fetchTweet = async (url: string) =>
    await request(app.getHttpServer()).get(`/news/embed/tweet?url=${encodeURIComponent(url)}`);

  it("serves a stored X post without calling X", async () => {
    const response = await fetchTweet(`https://twitter.com/i/web/status/${STORED_TWEET_ID}`);

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual(storedTweet);
    expect(tweetSource.load).not.toHaveBeenCalled();
  });

  it("answers 404 for an X post no article saved", async () => {
    const response = await fetchTweet("https://x.com/RLEsports/status/1");

    expect(response.status).toBe(404);
    expect(tweetSource.load).not.toHaveBeenCalled();
  });

  it("serves a match by public id with its computed slug", async () => {
    const response = await request(app.getHttpServer()).get("/matches/7250").expect(200);
    expect(response.body).toMatchObject({
      match: {
        publicId: 7250,
        slug: "karmine-corp-vs-team-falcons-rlcs-major-paris-2026-playoffs",
      },
    });
    expect(response.body).toHaveProperty("games", games);
  });

  it("serves a match by its legacy id", async () => {
    const response = await request(app.getHttpServer()).get(`/matches/${grandFinal.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty("match.publicId", 7250);
  });

  it.each([MISSING_MATCH_ID, "missing", "0", "-4"])(
    "answers 404 for the unknown match reference %s",
    async (reference) => {
      const response = await request(app.getHttpServer()).get(`/matches/${reference}`);

      expect(response.status).toBe(404);
    },
  );

  it("resolves each article match block under its key", async () => {
    const response = await request(app.getHttpServer())
      .get(`/matches/blocks?block=match:${grandFinal.id}&block=team:${BLOCK_TEAM_ID}:5`)
      .expect(200);

    expect(response.headers["cache-control"]).toBe("public, max-age=10");

    const { blocks } = z
      .object({ blocks: z.record(z.string(), z.array(z.unknown())) })
      .parse(response.body);

    expect(Object.keys(blocks)).toStrictEqual([
      `match:${grandFinal.id}`,
      `team:${BLOCK_TEAM_ID}:5`,
    ]);
    expect(blocks[`match:${grandFinal.id}`]).toHaveLength(1);
    expect(blocks[`team:${BLOCK_TEAM_ID}:5`]).toHaveLength(5);
    expect(blocks[`team:${BLOCK_TEAM_ID}:5`]?.[0]).toMatchObject({
      commentCount: 2,
      publicId: 7250,
      state: "upcoming",
    });
  });

  const tooManyBlocks = Array.from(
    { length: 21 },
    (_, index) => `block=match:0b8e7c62-4d0f-4c47-9a57-0e6a5c3d9f${String(index).padStart(2, "0")}`,
  ).join("&");

  it.each(["", "?block=team:falcons:5", `?${tooManyBlocks}`])(
    "rejects the malformed match blocks query %#",
    async (query) => {
      const response = await request(app.getHttpServer()).get(`/matches/blocks${query}`);

      expect(response.status).toBe(400);
    },
  );

  it("lists transfers with coerced pagination and period filters", async () => {
    const response = await request(app.getHttpServer())
      .get("/transfers?type=loan&from=2026-01-01&to=2026-06-30&limit=5")
      .expect(200);

    expect(response.body).toStrictEqual({ count: 0, transfers: [] });
    expect(transferService.findAndCount).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: new Date("2026-01-01"),
        limit: 5,
        offset: 0,
        to: new Date("2026-06-30"),
        type: "loan",
      }),
    );
  });

  it.each(["type=coach", "from=yesterday", "limit=500", "season=2026"])(
    "rejects the invalid transfer filter %s",
    async (query) => {
      const response = await request(app.getHttpServer()).get(`/transfers?${query}`);

      expect(response.status).toBe(400);
    },
  );
});
