import type { Redis as RedisClient } from "ioredis";
import { describe, it } from "vitest";
import { isoWeekIdFromDate, newsWeekPath } from "@sarpbc/utils";
import { z } from "zod";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import nodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { mapSequentially } from "../src/common/application/sequentially.ts";
import { mikroOrmEntities } from "../src/mikro-orm.entities.ts";
import type { TournamentQueries } from "../src/tournament/application/ports.ts";
import { TOURNAMENT_QUERIES } from "../src/tournament/infrastructure/competition-queries.tokens.ts";
import { verifyCompetitionImport } from "./scenarios/competition-import.mts";
import { verifyContentVersion } from "./scenarios/content-version.mts";
import {
  verifyCompetitionSyncLookups,
  verifyPandascoreAdoption,
  verifyRedistributableScope,
} from "./scenarios/competition-sync-lookups.mts";
import { verifyPlayerAwards } from "./scenarios/player-awards.mts";
import { verifyPlayerTournaments } from "./scenarios/player-tournaments.mts";
import { verifyManualBrackets } from "./scenarios/manual-brackets.mts";
import { verifyDoubleEliminationBracket } from "./scenarios/double-elimination-bracket.mts";
import { verifyMatchStats } from "./scenarios/match-stats.mts";
import { issueMcpToken } from "./scenarios/mcp-oauth.mts";
import { verifyOnThisDay } from "./scenarios/on-this-day.mts";
import { verifyPandascoreLink } from "./scenarios/pandascore-link.mts";
import { verifyRanking } from "./scenarios/ranking.mts";
import { verifyRecords } from "./scenarios/records.mts";
import { verifySitemap } from "./scenarios/sitemap.mts";
import { verifyStageDeletion } from "./scenarios/stage-deletion.mts";
import { verifyStreamProposals, verifyStreams } from "./scenarios/streams.mts";
import { verifyLineupProposals, verifyLineups } from "./scenarios/lineups.mts";
import { verifyTeamAliasProposals, verifyTeamAliases } from "./scenarios/team-aliases.mts";
import {
  byJoined,
  byText,
  reviewedProposal,
  toolFailure,
  toolProposal,
} from "./scenarios/support.mts";
import type {
  JsonResponse,
  Payload,
  Request,
  ReviewedProposal,
  ToolProposal,
} from "./scenarios/support.mts";
import type { EntityClass, FilterQuery } from "@mikro-orm/core";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { registerAuthRoutes } from "../src/auth/infrastructure/http/auth.routes.ts";
import type { Contract as ContractEntity } from "../src/roster/infrastructure/persistence/contract.entity.ts";

type Application = NestFastifyApplication;

const root = nodePath.resolve(import.meta.dirname, "..");
const compose = readFileSync(nodePath.resolve(root, "../../docker-compose.local.yml"), "utf-8");

const identified = z.object({ id: z.string() });

const userBody = identified.extend({ userName: z.string() });

const articleBody = identified.extend({ slug: z.string(), title: z.string() });

const teamBody = identified.extend({ name: z.string(), slug: z.string() });

const playerBody = identified.extend({ slug: z.string() });

const counted = z.object({ total: z.number() });

const pathEntry = z.object({ path: z.string() });

const photoBody = identified.extend({ url: z.string() });

const contractBody = identified.extend({ team: identified });

const participantBody = identified.extend({ team: teamBody });

const eventBody = identified.extend({ name: z.string(), slug: z.string() });

const tournamentBody = identified.extend({
  event: eventBody,
  participants: z.array(participantBody),
  slug: z.string(),
  source: z.string(),
});

const transferSide = z.object({ role: z.string(), team: z.object({ slug: z.string() }) });

const transferBody = z.object({
  date: z.string(),
  from: transferSide.nullable(),
  to: transferSide.nullable(),
  type: z.string(),
});

const vodBody = z.object({
  game: z.number(),
  language: z.string(),
  source: z.string().optional(),
  url: z.string(),
});

const eventList = z.object({
  count: z.number(),
  events: z.array(
    eventBody.extend({
      stages: z.array(z.object({ id: z.string(), matches: z.array(identified).optional() })),
    }),
  ),
});

const resolvedStage = z.object({
  kind: z.string(),
  tab: z.string(),
  tournament: identified,
});

const replyBody = identified.extend({ targetPath: z.string().optional() });

const notificationBody = identified.extend({ targetPath: z.string() });

type ContractWhere = FilterQuery<ContractEntity>;

const mcpContract = identified.extend({
  endDate: z.string().nullable(),
  leaveSourceUrl: z.string().nullable(),
  role: z.string(),
  startDate: z.string(),
  team: identified,
});

interface ContractChanges {
  contractId?: string;
  endDate?: string | null;
  role?: string;
}

const sourcedBody = identified.extend({ source: z.string() });

const mcpMatch = identified.extend({ participants: z.array(participantBody) });

const mcpLimitedMatch = identified.extend({ participants: z.undefined().optional() });

const mcpCreatedTournament = identified.extend({ participants: z.array(participantBody) });

const mcpTournament = identified.extend({
  matches: z.array(
    identified.extend({
      participants: z.array(z.object({ team: z.object({ name: z.string() }) })),
    }),
  ),
  participants: z.array(participantBody),
});

const mcpLimitedTournament = identified.extend({ participants: z.undefined().optional() });

interface Mergeable {
  id: string;
  mergedInto?: Identified | null;
}

const postBody = identified.extend({
  publicId: z.number(),
  slug: z.string(),
  title: z.string(),
});

const matchBody = identified.extend({ publicId: z.number(), slug: z.string() });

type MatchBody = z.infer<typeof matchBody>;

type Identified = z.infer<typeof identified>;

type UserBody = z.infer<typeof userBody>;

type ArticleBody = z.infer<typeof articleBody>;

type TeamBody = z.infer<typeof teamBody>;

type PlayerBody = z.infer<typeof playerBody>;

type TournamentBody = z.infer<typeof tournamentBody>;

type VodBody = z.infer<typeof vodBody>;

type ReplyBody = z.infer<typeof replyBody>;

const jsonValue = z.json();

const rpcMessage = z.object({
  error: z.unknown().optional(),
  result: z
    .object({
      content: z.array(z.object({ text: z.string() })).optional(),
      isError: z.boolean().optional(),
    })
    .optional(),
});

const portBindings = z.record(z.string(), z.array(z.object({ HostPort: z.string() })).nullable());

const composeImage = (name: string) => {
  const image = new RegExp(`image: (${name}:\\S+)`, "u").exec(compose)?.[1];

  if (image === undefined) {
    throw new Error(`docker-compose.local.yml has no ${name} image`);
  }

  return image;
};

const docker = (...args: string[]) =>
  execFileSync("docker", args, {
    encoding: "utf-8",
    timeout: 30_000,
  }).trim();

const cookies = (response: JsonResponse) => {
  const values = response.headers["set-cookie"];

  const session = (Array.isArray(values) ? values : [values]).find(
    (value) => value?.startsWith("sarpbc.session_token=") === true,
  );

  assert.ok(session !== undefined, "a session cookie is returned");
  assert.match(session, /HttpOnly/iu, "the session cookie is HttpOnly");

  return session.split(";")[0];
};

const teamNames = (participants: { team: { name: string } }[]) =>
  participants.map(({ team }) => team.name).toSorted();

const day = (value: Date | string | null | undefined) =>
  value === null || value === undefined ? value : new Date(value).toISOString().slice(0, 10);

const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");

describe("backend integration", () => {
  it("complete backend workflows with PostgreSQL, Redis and MikroORM migrations", async () => {
    const containers: string[] = [];
    const results: string[] = [];
    const failures: unknown[] = [];
    let application: Application | undefined;
    let redisClient: RedisClient | undefined;

    const container = async (
      service: string,
      image: string,
      port: number,
      environment: Record<string, string>,
      readiness: string[],
    ) => {
      const name = `sarpbc-integration-${service}-${randomUUID()}`;
      docker(
        "run",
        "--detach",
        "--rm",
        "--name",
        name,
        "--publish",
        `127.0.0.1::${port}`,
        ...Object.entries(environment).flatMap(([key, value]) => ["--env", `${key}=${value}`]),
        image,
      );
      containers.push(name);

      const ready = async (attempt: number) => {
        if (attempt >= 60) {
          throw new Error(`${service} did not become ready within 30 seconds`);
        }

        try {
          docker("exec", name, ...readiness);

          const binding = portBindings.parse(
            JSON.parse(docker("inspect", "--format", "{{json .NetworkSettings.Ports}}", name)),
          );

          const [published] = binding[`${port}/tcp`] ?? [];

          if (published?.HostPort === undefined) {
            throw new Error(`${service} port ${port} is not published`);
          }

          return Number(published.HostPort);
        } catch {
          await delay(500);

          return await ready(attempt + 1);
        }
      };

      return await ready(0);
    };

    const check = async (name: string, work: () => Promise<void>) => {
      await work();
      results.push(name);
      process.stdout.write(`PASS ${name}\n`);
    };

    try {
      const pgPort = await container(
        "postgres",
        composeImage("postgres"),
        5432,
        {
          POSTGRES_DB: "integration",
          POSTGRES_PASSWORD: "integration-only",
          POSTGRES_USER: "integration",
        },
        ["pg_isready", "-U", "integration", "-d", "integration"],
      );

      const redisPort = await container("redis", composeImage("redis"), 6379, {}, [
        "redis-cli",
        "ping",
      ]);

      Object.assign(process.env, {
        ADMIN_URL: "http://127.0.0.1:4002",
        API_URL: "http://127.0.0.1:4001",
        BETTER_AUTH_SECRET: "integration-only-secret-never-for-production",
        DB_HOST: "127.0.0.1",
        DB_NAME: "integration",
        DB_PASSWORD: "integration-only",
        DB_PORT: String(pgPort),
        DB_USER: "integration",
        FRONT_URL: "http://127.0.0.1:4000",
        GOOGLE_CLIENT_ID: "integration",
        GOOGLE_CLIENT_SECRET: "integration",
        NODE_ENV: "test",
        PANDASCORE_API_TOKEN: "integration-not-a-real-token",
        REDIS_HOST: "127.0.0.1",
        REDIS_PORT: String(redisPort),
      });
      await import("reflect-metadata");
      const { initLogger } = await import("evlog");
      initLogger({
        env: { environment: "test", service: "backend-integration" },
      });
      const { NestFactory } = await import("@nestjs/core");
      const { FastifyAdapter } = await import("@nestjs/platform-fastify");
      const { MikroORM } = await import("@mikro-orm/postgresql");
      const { SchedulerRegistry } = await import("@nestjs/schedule");
      const { EntitySchema, RequestContext, TransactionContext } = await import("@mikro-orm/core");
      const { AppModule } = await import("../src/app.module.ts");
      const { configureApp } = await import("../src/configure-app.ts");

      const app = await NestFactory.create<NestFastifyApplication>(
        AppModule,
        new FastifyAdapter(),
        {
          abortOnError: false,
          logger: false,
        },
      );

      application = app;
      await configureApp(app, ["http://127.0.0.1:4000", "http://127.0.0.1:4002"]);
      await registerAuthRoutes(app);
      const orm = app.get(MikroORM);

      const redirectOf = async (entity: EntityClass<Mergeable>, id: string) => {
        const findOneOrFailResult5 = await orm.em
          .fork()
          .findOneOrFail(entity, { id }, { populate: ["mergedInto"] });

        return findOneOrFailResult5.mergedInto?.id ?? null;
      };

      const insert = async (build: (em: ReturnType<typeof orm.em.fork>, id: string) => object) => {
        const em = orm.em.fork();
        const id = randomUUID();
        em.persist(build(em, id));
        await em.flush();

        return id;
      };

      const { default: Redis } = await import("ioredis");
      const redis = new Redis({ host: "127.0.0.1", port: redisPort });
      redisClient = redis;

      const request: Request = async (method, url, payload, cookie, status = 200, headers = {}) => {
        const requestHeaders = { ...headers };

        if (cookie !== undefined) {
          requestHeaders.cookie = cookie;
        }

        const response = await app.inject({
          headers: requestHeaders,
          method,
          payload,
          remoteAddress: "127.0.0.1",
          url,
        });

        assert.equal(response.statusCode, status, `${method} ${url}: ${response.body}`);

        return Object.assign(response, {
          json: <T,>(schema: z.ZodType<T>) => {
            const body: unknown = JSON.parse(response.body);

            return schema.parse(body);
          },
        });
      };

      const { User } = await import("../src/user/infrastructure/persistence/user.entity.ts");

      const [
        { Player: PlayerRow },
        { PlayerPhoto: PlayerPhotoRow },
        { Contract: ContractRow },
        { Team: TeamRow },
      ] = await Promise.all([
        import("../src/roster/infrastructure/persistence/player.entity.ts"),
        import("../src/roster/infrastructure/persistence/player-photo.entity.ts"),
        import("../src/roster/infrastructure/persistence/contract.entity.ts"),
        import("../src/roster/infrastructure/persistence/team.entity.ts"),
      ]);

      const rosterRows = {
        Contract: ContractRow,
        Player: PlayerRow,
        PlayerPhoto: PlayerPhotoRow,
        Team: TeamRow,
      };

      const { Reply } = await import("../src/reply/infrastructure/persistence/reply.entity.ts");

      const { ReplyReport } =
        await import("../src/reply/infrastructure/persistence/reply-report.entity.ts");

      const { ReplyNotification } =
        await import("../src/notification/infrastructure/persistence/reply-notification.entity.ts");

      const { PickemChoice } =
        await import("../src/game/pickem/infrastructure/persistence/pickem.entity.ts");

      const { AirRiddle } =
        await import("../src/game/airriddle/infrastructure/persistence/airriddle.entity.ts");

      await check(
        "MikroORM migrations rebuild PostgreSQL with no pending schema changes",
        async () => {
          orm.config.set("migrations", {
            ...orm.config.get("migrations"),
            emit: "js",
            path: nodePath.resolve(root, "dist/infrastructure/database/migrations"),
            pathTs: undefined,
            snapshot: false,
          });
          const { migrator } = orm;
          const pending = await migrator.getPending();
          assert.ok(pending.length > 0, "the fresh database has migrations to apply");
          const applied = await migrator.up();
          assert.equal(applied.length, pending.length);
          assert.deepEqual(await migrator.getPending(), []);
          assert.equal(await migrator.checkSchema(), false);
          const getUpdateSchemaSQLResult = await orm.schema.getUpdateSchemaSQL();
          assert.equal(getUpdateSchemaSQLResult.trim(), "");
          assert.deepEqual(await migrator.up(), []);
        },
      );
      await check("the production bundle keeps the entity names of the sources", async () => {
        const bundle = z
          .object({ default: z.object({ entities: z.array(z.instanceof(EntitySchema)) }) })
          .parse(await import(nodePath.resolve(root, "dist/mikro-orm.config.js")));

        assert.deepEqual(
          bundle.default.entities.map((entity) => entity.meta.className),
          mikroOrmEntities.map((entity) => entity.meta.className),
        );
      });
      await app.init();
      await app.getHttpAdapter().getInstance().ready();

      for (const job of app.get(SchedulerRegistry).getCronJobs().values()) {
        void job.stop();
      }

      let staffCookie: string;
      let memberCookie: string;
      let staff: UserBody;
      let member: UserBody;
      await check(
        "Better Auth signup, login, Google redirect, safe profile mapping and staff authorization",
        async () => {
          const fromFront = { origin: "http://127.0.0.1:4000" };

          const signup = async (email: string, name: string) =>
            cookies(
              await request(
                "POST",
                "/auth/sign-up/email",
                { email, name, password: "integration-password" },
                undefined,
                200,
                fromFront,
              ),
            );

          staffCookie = await signup("staff@example.test", "Integration Staff");
          memberCookie = await signup("member@example.test", "Integration Member");
          const response2 = await request("GET", "/user/profile", undefined, staffCookie);
          staff = response2.json(z.object({ user: userBody })).user;
          const response3 = await request("GET", "/user/profile", undefined, memberCookie);
          member = response3.json(z.object({ user: userBody })).user;
          assert.ok(!("password" in staff) && !("googleId" in staff));
          await request("GET", "/user/profile", undefined, undefined, 401);
          await request("POST", "/team", { name: "Forbidden" }, memberCookie, 403);
          await orm.em.fork().nativeUpdate(User, { id: staff.id }, { role: "admin" });

          const signIn = async (email: string) =>
            cookies(
              await request(
                "POST",
                "/auth/sign-in/email",
                { email, password: "integration-password" },
                undefined,
                200,
                fromFront,
              ),
            );

          staffCookie = await signIn("Staff@Example.test");
          await orm.em
            .fork()
            .getConnection()
            .execute(
              `update "session" set "expires_at" = now() - interval '1 minute' where "user_id" = ?`,
              [member.id],
            );
          await request("GET", "/user/profile", undefined, memberCookie, 401);
          memberCookie = await signIn("member@example.test");
          await request(
            "POST",
            "/auth/sign-in/email",
            { email: "staff@example.test", password: "incorrect" },
            undefined,
            401,
            fromFront,
          );
          await request("POST", "/team", { name: "Invalid", unexpected: true }, staffCookie, 400);

          const google = await request(
            "POST",
            "/auth/sign-in/social",
            { callbackURL: "http://127.0.0.1:4002/", provider: "google" },
            undefined,
            200,
            { origin: "http://127.0.0.1:4002" },
          );

          const googleUrl = new URL(google.json(z.object({ url: z.string() })).url);

          assert.equal(googleUrl.origin, "https://accounts.google.com");
          assert.equal(
            googleUrl.searchParams.get("redirect_uri"),
            "http://127.0.0.1:4001/auth/callback/google",
          );

          const response4 = await request(
            "PATCH",
            "/user/profile",
            { userName: "Integration Renamed" },
            memberCookie,
          );

          const patched = response4.json(z.object({ user: userBody }));

          assert.equal(patched.user.userName, "Integration Renamed");
        },
      );

      let article: ArticleBody;
      await check("news draft privacy, publication, French content and sitemap", async () => {
        const response5 = await request(
          "POST",
          "/news",
          {
            content: "<p>Published report</p>",
            contentFr: "<p>Rapport français</p>",
            title: "Integration News",
            titleFr: "Actualité intégration",
          },
          staffCookie,
          201,
        );

        article = response5.json(articleBody);
        await request("GET", `/news/${article.slug}`, undefined, undefined, 404);

        const response6 = await request(
          "GET",
          `/news/admin/${article.slug}`,
          undefined,
          staffCookie,
        );

        assert.equal(response6.json(z.object({ isDraft: z.boolean() })).isDraft, true);
        await request("PATCH", `/news/${article.slug}/publish`, {}, staffCookie, 204);
        const response7 = await request("GET", `/news/${article.slug}?locale=fr-FR`);
        assert.equal(response7.json(articleBody).title, "Actualité intégration");

        const response8 = await request(
          "POST",
          "/news",
          { content: "<p>Not public</p>", title: "Integration Secret Draft" },
          staffCookie,
          201,
        );

        const draft = response8.json(articleBody);

        await request("GET", `/news/${draft.slug}`, undefined, undefined, 404);
        const response9 = await request("GET", "/sitemap/news");
        assert.deepEqual(
          response9.json(z.array(pathEntry)).map(({ path }) => path),
          [`/news/${article.slug}`, newsWeekPath(isoWeekIdFromDate(new Date()))],
        );

        const response10 = await request("GET", "/news?locale=en-US&page=0&limit=10");

        const feed = response10.json(
          z.intersection(counted, z.object({ data: z.array(articleBody) })),
        );

        assert.equal(feed.total, 1);
        assert.deepEqual(
          feed.data.map((entry) => entry.slug),
          [article.slug],
        );
        const response11 = await request("GET", "/news?type=short&page=0&limit=10");
        assert.equal(response11.json(counted).total, 1);
        const response12 = await request("GET", "/news?type=article&page=0&limit=10");
        assert.equal(response12.json(counted).total, 0);

        const response13 = await request(
          "GET",
          "/news/admin?page=0&limit=10",
          undefined,
          staffCookie,
        );

        assert.equal(response13.json(counted).total, 2);

        const adminTotal = async (query: string) => {
          const response = await request(
            "GET",
            `/news/admin?page=0&limit=10&${query}`,
            undefined,
            staffCookie,
          );

          return response.json(counted).total;
        };

        assert.equal(await adminTotal("search=secret"), 1);
        assert.equal(await adminTotal("search=actualit%C3%A9"), 1);
        assert.equal(await adminTotal("status=draft"), 1);
        assert.equal(await adminTotal("status=published&type=article"), 0);
        await request("PATCH", `/news/${article.slug}/unpublish`, {}, staffCookie, 204);
        const response14 = await request("GET", "/sitemap/news");
        assert.deepEqual(response14.json(z.array(pathEntry)), []);
        const response15 = await request("GET", "/news?locale=en-US&page=0&limit=10");
        assert.equal(response15.json(counted).total, 0);
        await request("PATCH", `/news/${article.slug}/publish`, {}, staffCookie, 204);
      });

      await check("news review notes stay with staff and leave with their article", async () => {
        const response = await request(
          "POST",
          "/news",
          { content: "<p>Under review</p>", title: "Integration Reviewed Draft" },
          staffCookie,
          201,
        );

        const reviewed = response.json(articleBody);
        const notesPath = `/news/admin/${reviewed.slug}/notes`;
        const noteBody = z.object({ id: z.string(), resolvedAt: z.string().nullable() });

        const created = await request(
          "POST",
          notesPath,
          { body: "Source this claim.", locale: "en", quote: "Under review" },
          staffCookie,
          201,
        );

        const { note } = created.json(z.object({ note: noteBody }));

        await request("GET", notesPath, undefined, memberCookie, 403);

        const resolved = await request(
          "PATCH",
          `/news/admin/notes/${note.id}`,
          { resolved: true },
          staffCookie,
        );

        assert.notEqual(resolved.json(z.object({ note: noteBody })).note.resolvedAt, null);
        const listed = await request("GET", notesPath, undefined, staffCookie);
        assert.equal(listed.json(z.object({ notes: z.array(noteBody) })).notes.length, 1);

        await request("DELETE", `/news/${reviewed.slug}`, undefined, staffCookie, 204);
        await request("GET", notesPath, undefined, staffCookie, 404);
      });

      await check("news mentions filter the feed and relate articles", async () => {
        const zen = ':player{slug="integration-zen" label="zen"}';
        const vitality = ':team{slug="integration-vitality" label="Vitality"}';

        const publish = async (title: string, content: string) => {
          const response = await request("POST", "/news", { content, title }, staffCookie, 201);
          const created = response.json(articleBody);

          await request("PATCH", `/news/${created.slug}/publish`, {}, staffCookie, 204);

          return created;
        };

        const slugs = async (path: string) => {
          const response = await request("GET", path);

          return response
            .json(z.object({ data: z.array(articleBody) }))
            .data.map((entry) => entry.slug);
        };

        const departure = await publish("Mention Departure", `${zen} leaves ${vitality}.`);
        const signing = await publish("Mention Signing", `${vitality} sign a player.`);
        const title = await publish("Mention Title", `${zen} wins with ${vitality}.`);

        const rumour = await request(
          "POST",
          "/news",
          { content: `${zen} rumour.`, title: "Mention Draft" },
          staffCookie,
          201,
        );

        const draft = rumour.json(articleBody);

        assert.deepEqual(await slugs("/news?player=integration-zen&page=0&limit=10"), [
          title.slug,
          departure.slug,
        ]);
        assert.deepEqual(await slugs("/news?team=integration-vitality&page=0&limit=10"), [
          title.slug,
          signing.slug,
          departure.slug,
        ]);
        assert.deepEqual(await slugs("/news?tournament=integration-zen&page=0&limit=10"), []);
        await request("GET", "/news?player=a&team=b", undefined, undefined, 400);
        assert.deepEqual(await slugs(`/news/${departure.slug}/related`), [
          title.slug,
          signing.slug,
        ]);

        await request("PATCH", `/news/${title.slug}`, { content: "No names left." }, staffCookie);
        assert.deepEqual(await slugs(`/news/${departure.slug}/related`), [signing.slug]);
        assert.deepEqual(await slugs(`/news/${title.slug}/related`), []);

        const keptTeam = randomUUID();
        const mergedTeam = randomUUID();
        const em = orm.em.fork();

        em.create(
          rosterRows.Team,
          { id: keptTeam, name: "Mention Kept", slug: "integration-kept" },
          { partial: true },
        );
        await em.flush();
        em.create(
          rosterRows.Team,
          {
            id: mergedTeam,
            mergedInto: keptTeam,
            name: "Mention Merged",
            slug: "integration-merged",
          },
          { partial: true },
        );
        await em.flush();

        const merged = await publish(
          "Mention Merged Team",
          ':team{slug="integration-merged" label="Merged"} change name.',
        );

        assert.deepEqual(await slugs("/news?team=integration-kept&page=0&limit=10"), [merged.slug]);
        assert.deepEqual(await slugs("/news?team=integration-merged&page=0&limit=10"), []);
        await request("DELETE", `/news/${merged.slug}`, undefined, staffCookie, 204);
        await orm.em.fork().nativeDelete(rosterRows.Team, { id: mergedTeam });
        await orm.em.fork().nativeDelete(rosterRows.Team, { id: keptTeam });

        await Promise.all(
          [departure, signing, title, draft].map(async (created) => {
            await request("DELETE", `/news/${created.slug}`, undefined, staffCookie, 204);
          }),
        );
      });

      let team: TeamBody;
      let otherTeam: TeamBody;
      let player: PlayerBody;
      await check("teams, players, roster contracts and profile photo selection", async () => {
        const response16 = await request(
          "POST",
          "/team",
          { name: "Integration Alpha" },
          staffCookie,
          201,
        );

        ({ team } = response16.json(z.object({ team: teamBody })));

        const response17 = await request(
          "POST",
          "/team",
          { name: "Integration Beta" },
          staffCookie,
          201,
        );

        otherTeam = response17.json(z.object({ team: teamBody })).team;

        const response18 = await request(
          "POST",
          "/player",
          {
            imageUrl: "https://example.test/original.jpg",
            name: "Integration Player",
            nationality: "FR",
            teamId: team.id,
          },
          staffCookie,
          201,
        );

        ({ player } = response18.json(z.object({ player: playerBody })));
        const response19 = await request("GET", `/player/${player.id}`);
        assert.equal(
          response19.json(z.object({ player: z.object({ team: identified }) })).player.team.id,
          team.id,
        );

        const response20 = await request(
          "POST",
          `/player/${player.id}/photo`,
          { url: "https://example.test/profile.jpg" },
          staffCookie,
          201,
        );

        const { photo } = response20.json(z.object({ photo: photoBody }));

        const response21 = await request(
          "PATCH",
          `/player/${player.id}/photo/${photo.id}/set-profile`,
          {},
          staffCookie,
        );

        assert.equal(
          response21.json(z.object({ player: z.object({ imageUrl: z.string() }) })).player.imageUrl,
          photo.url,
        );
        const response22 = await request("GET", `/player/slug/${player.slug}`);
        assert.equal(
          response22
            .json(z.object({ player: z.object({ photos: z.array(z.string()) }) }))
            .player.photos.includes("https://example.test/original.jpg"),
          true,
        );

        const response23 = await request(
          "POST",
          `/player/${player.id}/contract`,
          { startDate: "2026-01-01", teamId: team.id },
          staffCookie,
          201,
        );

        const { contract } = response23.json(z.object({ contract: contractBody }));

        assert.equal(contract.team.id, team.id);
        const response24 = await request("GET", `/team/${team.id}/contract`);
        assert.equal(
          response24.json(z.object({ contracts: z.array(contractBody) })).contracts.length,
          1,
        );
        const response25 = await request("GET", `/team/${team.id}`);
        assert.equal(
          response25.json(z.object({ team: z.object({ players: z.array(identified) }) })).team
            .players[0].id,
          player.id,
        );

        await request(
          "POST",
          `/player/${player.id}/contract`,
          { endDate: "2025-12-31", role: "benched", startDate: "2025-03-01", teamId: otherTeam.id },
          staffCookie,
          201,
        );

        const movements = async (query: string) => {
          const response26 = await request("GET", `/transfers?${query}`);

          return response26
            .json(z.object({ transfers: z.array(transferBody) }))
            .transfers.map(({ type, date, from, to }) => [type, date, (to ?? from)?.team.slug]);
        };

        assert.deepEqual(await movements(`player=${player.slug}`), [
          ["arrival", "2026-01-01", team.slug],
          ["departure", "2025-12-31", otherTeam.slug],
          ["benched", "2025-03-01", otherTeam.slug],
        ]);
        assert.deepEqual(await movements(`team=${otherTeam.slug}&from=2025-06-01&to=2025-12-31`), [
          ["departure", "2025-12-31", otherTeam.slug],
        ]);
        assert.deepEqual(await movements(`team=${team.slug}&type=departure`), []);
      });

      let tournament: TournamentBody;
      let match: MatchBody;
      await check(
        "manual tournament, real Redis DTO cache and TTL, match creation and reads",
        async () => {
          const response27 = await request(
            "POST",
            "/tournaments",
            { name: "Integration Cup", teamIds: [team.id, otherTeam.id] },
            staffCookie,
            201,
          );

          ({ tournament } = response27.json(z.object({ tournament: tournamentBody })));
          assert.equal(tournament.source, "manual");
          assert.equal(tournament.participants.length, 2);
          await request(
            "POST",
            `/tournaments/${tournament.id}/enable-pickems`,
            { enabled: true },
            staffCookie,
            201,
          );

          const response28 = await request(
            "POST",
            `/tournaments/${tournament.id}/matches`,
            {
              beginAt: new Date(Date.now() + 86_400_000).toISOString(),
              name: "Integration Final",
              participantIds: tournament.participants.map((p) => p.id),
              status: "not_started",
            },
            staffCookie,
            201,
          );

          ({ match } = response28.json(z.object({ match: matchBody })));
          assert.ok(
            Number.isInteger(match.publicId) && match.publicId > 0,
            "created match has a public id",
          );
          assert.equal(match.slug, "integration-alpha-vs-integration-beta-integration-cup");

          const response29 = await request("GET", `/matches/${match.id}`);
          const byLegacyId = response29.json(z.object({ match: matchBody }));

          const response30 = await request("GET", `/matches/${match.publicId}`);
          const byPublicId = response30.json(z.object({ match: matchBody }));

          assert.deepEqual(byPublicId.match, byLegacyId.match);
          assert.equal(byPublicId.match.id, match.id);
          assert.equal(byPublicId.match.publicId, match.publicId);
          assert.equal(byPublicId.match.slug, match.slug);
          await request("GET", `/matches/${match.publicId + 1000}`, undefined, undefined, 404);
          await request("GET", "/matches/not-a-match", undefined, undefined, 404);
          await request("GET", "/matches/upcoming?limit=abc", undefined, undefined, 400);
          await request("GET", "/matches/results?offset=-1", undefined, undefined, 400);

          const response31 = await request(
            "GET",
            `/matches/upcoming?tournamentId=${tournament.id}`,
          );

          const listed = response31.json(z.object({ upcoming: z.array(matchBody) }));

          assert.equal(listed.upcoming[0].publicId, match.publicId);
          assert.equal(listed.upcoming[0].slug, match.slug);

          const response32 = await request(
            "GET",
            `/matches/upcoming?tournamentId=${tournament.id}`,
          );

          assert.equal(response32.json(counted).total, 1);

          const response33 = await request("GET", `/tournaments/${tournament.id}`);
          const firstBody = response33.json(z.unknown());

          const first = z
            .object({
              tournament: z.object({
                matches: z.array(z.object({ beginAt: z.string() })),
                participants: z.array(participantBody),
              }),
            })
            .parse(firstBody);

          const response34 = await request("GET", `/tournaments/${tournament.id}`);
          const second = response34.json(z.unknown());
          assert.deepEqual(firstBody, second);
          assert.match(first.tournament.matches[0].beginAt, /^\d{4}-\d{2}-\d{2}T/u);
          assert.equal(
            first.tournament.participants[0].team.id,
            tournament.participants[0].team.id,
          );
          const ttl = await redis.ttl(`tournament:${tournament.id}`);
          assert.ok(ttl > 0 && ttl <= 60, `cache TTL is seconds, observed ${ttl}`);
          await request(
            "PATCH",
            `/tournaments/${tournament.id}`,
            { name: "Integration Cup Updated" },
            staffCookie,
          );
          assert.equal(await redis.exists(`tournament:${tournament.id}`), 0);
          const response35 = await request("GET", `/tournaments/${tournament.id}`);
          assert.equal(
            response35.json(z.object({ tournament: z.object({ name: z.string() }) })).tournament
              .name,
            "Integration Cup Updated",
          );
          const { RedisService } = await import("../src/infrastructure/redis/redis.service.ts");
          await app.get(RedisService).set("integration:expires", "value", 1);
          assert.equal(await redis.get("integration:expires"), "value");
          const expiresInMs = await redis.pttl("integration:expires");
          assert.ok(
            expiresInMs > 0 && expiresInMs <= 1000,
            `expected a 1 s expiry, got ${expiresInMs} ms`,
          );
        },
      );

      await check(
        "article match blocks scope matches to a team through its participations",
        async () => {
          const keys = [
            `team:${team.id}:1`,
            `team:${otherTeam.id}:5`,
            `tournament:${tournament.id}:5`,
            "team:00000000-0000-4000-8000-000000000000:5",
          ];

          const response36 = await request(
            "GET",
            `/matches/blocks?${keys.map((key) => `block=${key}`).join("&")}`,
          );

          const { blocks } = response36.json(
            z.object({
              blocks: z.record(
                z.string(),
                z.array(z.object({ id: z.string(), state: z.string() })),
              ),
            }),
          );

          for (const key of keys.slice(0, 3)) {
            assert.deepEqual(
              blocks[key].map((item) => [item.id, item.state]),
              [[match.id, "upcoming"]],
              key,
            );
          }

          assert.deepEqual(blocks[keys[3]], []);
        },
      );

      await check("per-game VOD links persist as validated jsonb on the match", async () => {
        const vods = [
          { game: 2, language: "FR", url: "https://youtu.be/second?t=1h2m3s" },
          { game: 1, language: "en", url: "https://www.twitch.tv/videos/1?t=95" },
          { game: 1, language: "en", url: "https://www.twitch.tv/videos/1?t=95" },
        ];

        await request("PUT", `/tournaments/matches/${match.id}/vods`, { vods }, memberCookie, 403);

        const response37 = await request(
          "PUT",
          `/tournaments/matches/${match.id}/vods`,
          { vods },
          staffCookie,
        );

        const saved = response37.json(z.object({ match: z.object({ vods: z.array(vodBody) }) }))
          .match.vods;

        const expected = [
          { game: 1, language: "en", source: "twitch", url: "https://www.twitch.tv/videos/1?t=95" },
          { game: 2, language: "fr", source: "youtube", url: "https://youtu.be/second?t=1h2m3s" },
        ];

        assert.deepEqual(saved, expected);
        const response38 = await request("GET", `/matches/${match.publicId}`);
        assert.deepEqual(
          response38.json(z.object({ match: z.object({ vods: z.array(vodBody) }) })).match.vods,
          expected,
        );

        const [row] = await orm.em
          .getConnection()
          .execute<{ vods: VodBody[] }[]>(`select vods from "match" where id = ?`, [match.id]);

        assert.deepEqual(row.vods, expected);
        await request(
          "PUT",
          `/tournaments/matches/${match.id}/vods`,
          { vods: [{ game: 1, language: "en", url: "http://youtu.be/x" }] },
          staffCookie,
          400,
        );
        const response39 = await request("GET", `/matches/${match.id}`);
        assert.deepEqual(
          response39.json(z.object({ match: z.object({ vods: z.array(vodBody) }) })).match.vods,
          expected,
        );
        await request(
          "PUT",
          `/tournaments/matches/00000000-0000-4000-8000-000000000000/vods`,
          { vods: [] },
          staffCookie,
          404,
        );

        const { accessToken: vodToken, clientId: vodClient } = await issueMcpToken(
          request,
          staffCookie,
          "VOD MCP",
        );

        const setGameVods = async (game: number) =>
          await request(
            "POST",
            "/mcp",
            {
              id: game,
              jsonrpc: "2.0",
              method: "tools/call",
              params: {
                arguments: {
                  game,
                  links: [{ language: "en", url: `https://youtu.be/game${game}` }],
                  matchId: match.id,
                },
                name: "set_match_game_vods",
              },
            },
            undefined,
            200,
            {
              accept: "application/json, text/event-stream",
              authorization: `Bearer ${vodToken}`,
              "content-type": "application/json",
            },
          );

        await Promise.all([3, 4, 5].map(setGameVods));
        const response41 = await request("GET", `/matches/${match.id}`);
        assert.deepEqual(
          response41
            .json(z.object({ match: z.object({ vods: z.array(vodBody) }) }))
            .match.vods.map((vod) => vod.game),
          [1, 2, 3, 4, 5],
        );
        await request("DELETE", `/mcp/connections/${vodClient}`, undefined, staffCookie, 204);
      });

      await check(
        "watch streams inherit from event to tournament to match and a match override replaces them",
        async () => {
          await verifyStreams({ match, memberCookie, request, staffCookie, tournament });
        },
      );

      let lineupFixtures: Awaited<ReturnType<typeof verifyLineups>>;
      await check(
        "series lineups replace per match, flag stand-ins and keep start.gg lineups on the site",
        async () => {
          lineupFixtures = await verifyLineups({
            match,
            memberCookie,
            player,
            request,
            staffCookie,
            tournament,
          });
        },
      );

      let aliasFixtures: Awaited<ReturnType<typeof verifyTeamAliases>>;
      await check(
        "dated team aliases name past stages and matches, feed search and refuse Liquipedia",
        async () => {
          aliasFixtures = await verifyTeamAliases({ memberCookie, request, staffCookie });
        },
      );

      await check(
        "tournament events: list, event and stage paths, legacy ids and 404s",
        async () => {
          assert.equal(tournament.slug, "integration-cup");
          assert.deepEqual(
            { name: tournament.event.name, slug: tournament.event.slug },
            { name: "Integration Cup", slug: "integration-cup" },
          );
          const response42 = await request("GET", "/events?limit=100");
          const listed = response42.json(eventList);
          const listedEvent = listed.events.find((event) => event.id === tournament.event.id);
          assert.ok(listedEvent, "the manual tournament is listed as an event");
          assert.ok(listed.count >= 1);
          assert.equal(listedEvent.name, "Integration Cup Updated");
          assert.deepEqual(
            listedEvent.stages.map((stage) => [stage.id, stage.matches]),
            [[tournament.id, undefined]],
          );
          const response43 = await request("GET", "/events?pickems=false&limit=100");
          const pickems = response43.json(eventList);
          assert.ok(!pickems.events.some((event) => event.id === tournament.event.id));
          const response44 = await request("GET", "/events?activeOnly=true&limit=100");
          const active = response44.json(eventList);
          assert.ok(active.events.some((event) => event.id === tournament.event.id));

          const response45 = await request("GET", "/events/resolve/Integration-Cup");

          const event = response45.json(
            z.object({
              event: z.object({
                slug: z.string(),
                stages: z.array(z.object({ id: z.string(), matches: z.array(identified) })),
              }),
              kind: z.string(),
            }),
          );

          assert.equal(event.kind, "event");
          assert.equal(event.event.slug, "integration-cup");
          assert.equal(event.event.stages[0].id, tournament.id);
          assert.equal(event.event.stages[0].matches[0].id, match.id);

          const response46 = await request(
            "GET",
            "/events/resolve/integration-cup/integration-cup",
          );

          const stage = response46.json(resolvedStage);

          assert.deepEqual(
            [stage.kind, stage.tab, stage.tournament.id],
            ["stage", "overview", tournament.id],
          );

          const response47 = await request("GET", `/events/resolve/${tournament.id}`);

          const legacy = response47.json(
            z.intersection(
              resolvedStage,
              z.object({
                tournament: z.object({
                  event: z.object({ slug: z.string() }),
                  slug: z.string(),
                }),
              }),
            ),
          );

          assert.deepEqual(
            [legacy.kind, legacy.tab, legacy.tournament.event.slug, legacy.tournament.slug],
            ["stage", "overview", "integration-cup", "integration-cup"],
          );

          const response48 = await request("GET", `/events/resolve/${tournament.id}/matches`);
          const legacyMatches = response48.json(resolvedStage);

          assert.equal(legacyMatches.tab, "matches");

          await Promise.all(
            [
              "/events/resolve/no-such-event",
              "/events/resolve/integration-cup/no-such-stage",
              `/events/resolve/${tournament.id}/overview`,
              "/events/resolve/7d4c1a52-3c1f-4f0e-8a7b-9e0d1c2b3a4f",
            ].map(async (path) => await request("GET", path, undefined, undefined, 404)),
          );

          await request(
            "POST",
            "/tournaments",
            { name: "Integration Clash", slug: "integration-cup" },
            staffCookie,
            409,
          );

          const response49 = await request(
            "POST",
            "/tournaments",
            { name: "Integration Cup" },
            staffCookie,
            201,
          );

          const generated = response49.json(z.object({ tournament: tournamentBody })).tournament;

          assert.equal(generated.event.slug, "integration-cup-2");

          const response50 = await request(
            "PATCH",
            `/tournaments/${generated.id}`,
            { slug: "integration-cup-replay" },
            staffCookie,
          );

          const renamed = response50.json(z.object({ tournament: tournamentBody })).tournament;

          assert.deepEqual(
            [renamed.slug, renamed.event.slug],
            ["integration-cup", "integration-cup-replay"],
          );
          await request("GET", "/events/resolve/integration-cup-2", undefined, undefined, 404);
        },
      );

      await check(
        "concurrent picks preserve unique user/match and scoring is idempotent",
        async () => {
          const participantId = tournament.participants[0].id;
          await Promise.all(
            Array.from(
              { length: 4 },
              async () =>
                await request(
                  "POST",
                  `/pickem/match/${match.id}/pick`,
                  { pickedParticipantId: participantId },
                  memberCookie,
                  201,
                ),
            ),
          );
          assert.equal(
            await orm.em.fork().count(PickemChoice, {
              match: { id: match.id },
              user: { id: member.id },
            }),
            1,
          );
          await request(
            "PUT",
            `/tournaments/matches/${match.id}/winner`,
            { winnerId: participantId },
            staffCookie,
          );
          await request("POST", `/pickem/matches/${match.id}/validate`, {}, staffCookie, 201);

          const response51 = await request(
            "POST",
            `/pickem/matches/${match.id}/validate`,
            {},
            staffCookie,
            201,
          );

          assert.equal(response51.json(z.object({ updated: z.number() })).updated, 0);

          const response52 = await request(
            "GET",
            `/pickem/tournament/${tournament.id}/user/picks`,
            undefined,
            memberCookie,
          );

          const { picks } = response52.json(
            z.object({
              picks: z.array(z.object({ points: z.number(), scored: z.boolean() })),
            }),
          );

          assert.equal(picks.length, 1);
          assert.equal(picks[0].points, 5);
          assert.equal(picks[0].scored, true);

          const response53 = await request(
            "GET",
            `/pickem/tournament/${tournament.id}/leaderboard`,
          );

          assert.equal(
            response53.json(z.object({ leaderboard: z.array(z.object({ points: z.number() })) }))
              .leaderboard[0].points,
            5,
          );
          await request(
            "POST",
            `/pickem/match/${match.id}/pick`,
            { pickedParticipantId: participantId },
            memberCookie,
            400,
          );
        },
      );

      let rootReply: ReplyBody;
      let childReply: ReplyBody;
      await check(
        "comment threads, direct reply notifications, reporting and cascading deletion",
        async () => {
          const response54 = await request(
            "POST",
            "/replies",
            { content: "Root comment", newsArticleId: article.id },
            staffCookie,
            201,
          );

          rootReply = response54.json(z.object({ reply: replyBody })).reply;

          const response55 = await request(
            "POST",
            "/replies",
            {
              content: "A reply",
              newsArticleId: article.id,
              replyToId: rootReply.id,
            },
            memberCookie,
            201,
          );

          childReply = response55.json(z.object({ reply: replyBody })).reply;

          const response56 = await request(
            "GET",
            `/replies?targetType=newsArticle&targetId=${article.id}&page=0&limit=10`,
          );

          const thread = response56.json(
            z.intersection(
              counted,
              z.object({ replies: z.array(z.object({ replies: z.array(replyBody) })) }),
            ),
          );

          assert.equal(thread.total, 1);
          assert.equal(thread.replies[0].replies[0].id, childReply.id);

          const response57 = await request(
            "GET",
            "/notifications/unread-count",
            undefined,
            staffCookie,
          );

          assert.equal(response57.json(z.object({ count: z.number() })).count, 1);

          const response58 = await request("GET", "/notifications", undefined, staffCookie);

          const { notifications } = response58.json(
            z.object({ notifications: z.array(notificationBody) }),
          );

          assert.equal(notifications.length, 1);
          await request(
            "PATCH",
            "/notifications/read",
            { ids: [notifications[0].id] },
            staffCookie,
          );

          const response59 = await request(
            "GET",
            "/notifications/unread-count",
            undefined,
            staffCookie,
          );

          assert.equal(response59.json(z.object({ count: z.number() })).count, 0);

          const notificationCount = async () => {
            const response = await request("GET", "/notifications", undefined, staffCookie);

            return response.json(z.object({ notifications: z.array(notificationBody) }))
              .notifications.length;
          };

          const setHidden = async (id: string, hiddenAt: Date | null) => {
            await orm.em.fork().nativeUpdate(Reply, { id }, { hiddenAt });
          };

          await request("PATCH", `/replies/${childReply.id}/hide`, undefined, staffCookie, 204);
          assert.equal(await notificationCount(), 0);
          await setHidden(childReply.id, null);
          await setHidden(rootReply.id, new Date());
          assert.equal(await notificationCount(), 0);
          await setHidden(rootReply.id, null);
          assert.equal(await notificationCount(), 1);
          await request(
            "POST",
            `/replies/${rootReply.id}/report`,
            { reason: "spam" },
            memberCookie,
            201,
          );
          await request(
            "POST",
            `/replies/${rootReply.id}/report`,
            { reason: "spam" },
            memberCookie,
            409,
          );
          await request("GET", "/moderation/replies", undefined, memberCookie, 403);
          await request("GET", "/moderation/replies", undefined, staffCookie);
          await request("DELETE", `/replies/${rootReply.id}`, undefined, staffCookie, 204);
          assert.equal(
            await orm.em.fork().count(Reply, { id: { $in: [rootReply.id, childReply.id] } }),
            0,
          );
          assert.equal(await orm.em.fork().count(ReplyNotification, {}), 0);
          assert.equal(await orm.em.fork().count(ReplyReport, {}), 0);
        },
      );

      await check(
        "match and forum post comments link notifications and moderation to canonical paths",
        async () => {
          const postId = randomUUID();

          const response60 = await request("GET", "/forum");
          const { topics } = response60.json(z.object({ topics: z.array(identified) }));

          const response61 = await request(
            "POST",
            "/posts",
            {
              content: "Body",
              id: postId,
              title: "Linked Discussion",
              topicId: topics[0].id,
            },
            memberCookie,
            201,
          );

          const post = response61.json(z.object({ publicId: z.number() }));

          const response62 = await request("GET", `/matches/${match.publicId}`);
          const renamed = response62.json(z.object({ match: matchBody })).match;

          const targets = [
            {
              body: { matchId: match.id },
              path: `/matches/${renamed.publicId}/${renamed.slug}`,
            },
            {
              body: { postId },
              path: `/forum/post/${post.publicId}/linked-discussion`,
            },
          ];

          await mapSequentially(targets, async ({ body, path }) => {
            const response63 = await request(
              "POST",
              "/replies",
              { content: "Root", ...body },
              staffCookie,
              201,
            );

            const threadRoot = response63.json(z.object({ reply: replyBody })).reply;

            await request(
              "POST",
              "/replies",
              { content: "Answer", ...body, replyToId: threadRoot.id },
              memberCookie,
              201,
            );

            const response64 = await request("GET", "/notifications", undefined, staffCookie);

            const { notifications } = response64.json(
              z.object({ notifications: z.array(notificationBody) }),
            );

            assert.equal(notifications[0].targetPath, path);
            await request("PATCH", "/notifications/read", {}, staffCookie);
            await request(
              "POST",
              `/replies/${threadRoot.id}/report`,
              { reason: "spam" },
              memberCookie,
              201,
            );

            const response65 = await request("GET", "/moderation/replies", undefined, staffCookie);

            const moderated = response65.json(
              z.union([z.array(replyBody), z.object({ replies: z.array(replyBody) })]),
            );

            const reported = (Array.isArray(moderated) ? moderated : moderated.replies).find(
              (reply) => reply.id === threadRoot.id,
            );

            assert.ok(reported, "the reported reply is moderated");
            assert.equal(reported.targetPath, path);
            await request("DELETE", `/replies/${threadRoot.id}`, undefined, staffCookie, 204);
          });

          await request("DELETE", `/posts/${postId}`, undefined, staffCookie, 204);
        },
      );

      await check(
        "real reply + notification transaction rolls back both flushed writes",
        async () => {
          const { transactionalReplies } =
            await import("../src/reply/infrastructure/composition.ts");

          const em = orm.em.fork();
          const id = randomUUID();
          const failure = new Error("injected after second SQL write");
          await assert.rejects(
            async () =>
              await RequestContext.create(
                em,
                async () =>
                  await transactionalReplies(em).run(async (scope) => {
                    await scope.replies.save({
                      author: { id: member.id, userName: member.userName },
                      content: "Must roll back",
                      createdAt: new Date(),
                      hiddenAt: null,
                      id,
                      match: null,
                      newsArticle: {
                        id: article.id,
                        slug: article.slug,
                        title: article.title,
                      },
                      post: null,
                      replyTo: null,
                    });
                    await scope.notifications.createForDirectReply(staff.id, id);
                    const tx = TransactionContext.getEntityManager();
                    assert.ok(tx, "the adapter provides a real transaction context");
                    await tx.flush();
                    assert.equal(await tx.count(Reply, { id }), 1);
                    assert.equal(await tx.count(ReplyNotification, { reply: { id } }), 1);
                    throw failure;
                  }),
              ),
            (error) => error === failure,
          );
          assert.equal(await orm.em.fork().count(Reply, { id }), 0);
          assert.equal(await orm.em.fork().count(ReplyNotification, { reply: { id } }), 0);
        },
      );

      await check(
        "notification SQL constraint failure rolls back an already inserted reply",
        async () => {
          const { transactionalReplies } =
            await import("../src/reply/infrastructure/composition.ts");

          const { ForeignKeyConstraintViolationException } = await import("@mikro-orm/core");
          const em = orm.em.fork();
          const id = randomUUID();
          await assert.rejects(
            async () =>
              await RequestContext.create(
                em,
                async () =>
                  await transactionalReplies(em).run(async (scope) => {
                    const tx = TransactionContext.getEntityManager();
                    assert.ok(tx, "the adapter provides a real transaction context");
                    await scope.replies.save({
                      author: { id: member.id, userName: member.userName },
                      content: "Rolled back after SQL constraint",
                      createdAt: new Date(),
                      hiddenAt: null,
                      id,
                      match: null,
                      newsArticle: {
                        id: article.id,
                        slug: article.slug,
                        title: article.title,
                      },
                      post: null,
                      replyTo: null,
                    });
                    await tx.flush();
                    assert.equal(
                      await tx.count(Reply, { id }),
                      1,
                      "first SQL insert happened before the failure",
                    );
                    await scope.notifications.createForDirectReply(randomUUID(), id);
                    await tx.flush();
                    assert.fail(
                      "the notification recipient foreign key must reject the second SQL write",
                    );
                  }),
              ),
            (error) =>
              error instanceof ForeignKeyConstraintViolationException &&
              error.code === "23503" &&
              "constraint" in error &&
              error.constraint === "reply_notification_recipient_id_foreign",
          );
          assert.equal(await orm.em.fork().count(Reply, { id }), 0);
          assert.equal(await orm.em.fork().count(ReplyNotification, { reply: { id } }), 0);
        },
      );

      await check("real roster + photo transaction rolls back both flushed writes", async () => {
        const { MikroRosterTransaction } =
          await import("../src/roster/infrastructure/persistence/roster.transaction.ts");

        const { PlayerPhoto } = await import("../src/roster/domain/player-photo.ts");
        const em = orm.em.fork();

        const before = await em.findOneOrFail(rosterRows.Player, {
          id: player.id,
        });

        const original = before.imageUrl;
        const photo = new PlayerPhoto();
        const failure = new Error("injected after player and photo SQL writes");
        await assert.rejects(
          async () =>
            await RequestContext.create(
              em,
              async () =>
                await new MikroRosterTransaction(em, { publish: async () => {} }).run(
                  async (scope) => {
                    const model = await scope.players.findById(player.id);
                    assert.ok(model, "the player exists");
                    model.imageUrl = "https://example.test/rolled-back.jpg";
                    await scope.players.save(model);
                    photo.player = model;
                    photo.url = "https://example.test/rollback-archive.jpg";
                    await scope.photos.save(photo);
                    const tx = TransactionContext.getEntityManager();
                    assert.ok(tx, "the adapter provides a real transaction context");
                    await tx.flush();
                    assert.equal(await tx.count(rosterRows.PlayerPhoto, { id: photo.id }), 1);

                    const findOneOrFailResult = await tx.findOneOrFail(rosterRows.Player, {
                      id: player.id,
                    });

                    assert.equal(findOneOrFailResult.imageUrl, model.imageUrl);
                    throw failure;
                  },
                ),
            ),
          (error) => error === failure,
        );
        assert.equal(await orm.em.fork().count(rosterRows.PlayerPhoto, { id: photo.id }), 0);

        const findOneOrFailResult2 = await orm.em
          .fork()
          .findOneOrFail(rosterRows.Player, { id: player.id });

        assert.equal(findOneOrFailResult2.imageUrl, original);
      });

      await check(
        "MCP OAuth discovery, consent, current staff roles and disconnection",
        async () => {
          const unauthenticated = await request("GET", "/mcp", undefined, undefined, 401);

          assert.equal(
            unauthenticated.headers["www-authenticate"],
            'Bearer scope="sarpbc:mcp", resource_metadata="http://127.0.0.1:4001/.well-known/oauth-protected-resource/mcp"',
          );

          const resource = await request("GET", "/.well-known/oauth-protected-resource/mcp");

          assert.deepEqual(
            resource.json(
              z.object({ authorization_servers: z.array(z.string()), resource: z.string() }),
            ),
            {
              authorization_servers: ["http://127.0.0.1:4001/auth"],
              resource: "http://127.0.0.1:4001/mcp",
            },
          );

          const metadata = await request("GET", "/.well-known/oauth-authorization-server/auth");

          assert.equal(
            metadata.json(z.object({ registration_endpoint: z.string() })).registration_endpoint,
            "http://127.0.0.1:4001/auth/oauth2/register",
          );

          const { accessToken, clientId } = await issueMcpToken(
            request,
            staffCookie,
            "Integration assistant",
          );

          const bearer = { authorization: `Bearer ${accessToken}` };

          await request("GET", "/mcp", undefined, undefined, 405, bearer);
          await request("GET", "/mcp", undefined, undefined, 401, {
            authorization: `Bearer ${accessToken}x`,
          });
          await orm.em.fork().nativeUpdate(User, { id: staff.id }, { role: "journalist" });
          await request("GET", "/mcp", undefined, undefined, 405, bearer);
          await orm.em.fork().nativeUpdate(User, { id: staff.id }, { role: null });
          await request("GET", "/mcp", undefined, undefined, 403, bearer);
          await orm.em.fork().nativeUpdate(User, { id: staff.id }, { role: "admin" });

          const memberAccess = await issueMcpToken(request, memberCookie, "Member assistant");

          await request("GET", "/mcp", undefined, undefined, 403, {
            authorization: `Bearer ${memberAccess.accessToken}`,
          });

          const listed = await request("GET", "/mcp/connections", undefined, staffCookie);

          assert.deepEqual(
            listed
              .json(z.object({ connections: z.array(z.object({ name: z.string().nullable() })) }))
              .connections.map((connection) => connection.name),
            ["Integration assistant"],
          );
          await request("DELETE", `/mcp/connections/${clientId}`, undefined, memberCookie, 204);
          await request("GET", "/mcp", undefined, undefined, 405, bearer);
          await request("DELETE", `/mcp/connections/${clientId}`, undefined, staffCookie, 204);
          await request("GET", "/mcp", undefined, undefined, 401, bearer);
        },
      );

      await check("MCP roster proposals, approval, merges and start.gg sources", async () => {
        const { accessToken: rosterToken, clientId: rosterClient } = await issueMcpToken(
          request,
          staffCookie,
          "Roster MCP",
        );

        let rpcId = 0;

        const mcpResult = async function mcpResult(name: string, args: Payload) {
          rpcId += 1;

          const response = await request(
            "POST",
            "/mcp",
            {
              id: rpcId,
              jsonrpc: "2.0",
              method: "tools/call",
              params: { arguments: args, name },
            },
            undefined,
            200,
            {
              accept: "application/json, text/event-stream",
              authorization: `Bearer ${rosterToken}`,
              "content-type": "application/json",
            },
          );

          const data = response.body.split("\n").find((line) => line.startsWith("data: "));

          const message = rpcMessage.parse(
            JSON.parse(data === undefined ? response.body : data.slice("data: ".length)),
          );

          if (message.error !== undefined) {
            return { error: true };
          }

          assert.ok(message.result, "the MCP response carries a result");

          if (message.result.isError === true) {
            return { error: true };
          }

          const text = message.result.content?.[0]?.text;
          assert.ok(text !== undefined, "the MCP result carries content");

          return jsonValue.parse(JSON.parse(text));
        };

        function callTool(name: string, args: Payload): Promise<ToolProposal>;
        function callTool<T>(name: string, args: Payload, schema: z.ZodType<T>): Promise<T>;

        async function callTool<T>(name: string, args: Payload, schema?: z.ZodType<T>) {
          return (schema ?? toolProposal).parse(await mcpResult(name, args));
        }

        async function review(
          proposal: ToolProposal,
          action?: "approve" | "reject",
        ): Promise<ReviewedProposal>;
        async function review(
          proposal: ToolProposal,
          action: "approve" | "reject",
          refusedWith: number,
        ): Promise<undefined>;

        async function review(
          proposal: ToolProposal,
          action: "approve" | "reject" = "approve",
          refusedWith?: number,
        ) {
          const response = await request(
            "POST",
            `/roster-proposals/${proposal.proposalId}/${action}`,
            undefined,
            staffCookie,
            refusedWith ?? 200,
          );

          return refusedWith === undefined
            ? response.json(z.object({ proposal: reviewedProposal })).proposal
            : undefined;
        }

        const applied = async (tool: string, args: Payload) => {
          const proposal = await callTool(tool, args);
          assert.equal(proposal.status, "pending", `${tool} is queued`);
          const result = await review(proposal);
          assert.equal(result.status, "applied");
          assert.ok(result.entityId !== null, `${tool} created an entity`);

          return result.entityId;
        };

        const source = "https://x.com/integration/status/1";

        const alpha = await applied("create_team", {
          name: "MCP Alpha",
          sourceUrl: source,
        });

        const beta = await applied("create_team", {
          name: "MCP Beta",
          sourceUrl: source,
        });

        const teamSource = async () => {
          const response = await request("GET", `/team/${alpha}`);

          return response.json(z.object({ team: z.object({ sourceUrl: z.string().nullable() }) }))
            .team.sourceUrl;
        };

        assert.equal(await teamSource(), source, "an approved creation records its source");
        const officialSource = "https://www.rocketleague.com/en/news/rlcs-official-rules";

        await callTool(
          "set_source",
          { id: alpha, sourceUrl: officialSource, target: "team" },
          z.object({ sourceUrl: z.string() }),
        );
        assert.equal(await teamSource(), officialSource, "set_source replaces only the source");

        const duplicate = await callTool("create_team", {
          name: "MCP Alpha",
          sourceUrl: source,
        });

        await review(duplicate, "approve", 409);

        const response69 = await request("GET", "/roster-proposals", undefined, staffCookie);

        const pending = response69.json(
          z.object({
            names: z.record(z.string(), z.string()),
            proposals: z.array(z.object({ id: z.string(), status: z.string() })),
          }),
        );

        assert.deepEqual(
          pending.proposals.map((proposal) => [proposal.id, proposal.status]),
          [[duplicate.proposalId, "pending"]],
        );
        assert.equal(pending.names[staff.id], "Integration Staff");
        await request("GET", "/roster-proposals", undefined, memberCookie, 403);
        const reviewResult = await review(duplicate, "reject");
        assert.equal(reviewResult.status, "rejected");
        await review(duplicate, "approve", 400);

        const chain = async (teamName: string, playerName: string) => {
          const batch = await callTool(
            "batch",
            {
              steps: [
                { id: "team", input: { name: teamName, sourceUrl: source }, tool: "create_team" },
                {
                  input: {
                    effectiveDate: "2026-01-05",
                    name: playerName,
                    sourceUrl: source,
                    teamId: "$team.entityRef",
                  },
                  tool: "create_player",
                },
              ],
            },
            z.object({ steps: z.array(z.object({ result: toolProposal })) }),
          );

          const [teamProposal, playerProposal] = batch.steps.map(({ result }) => result);
          assert.ok(teamProposal !== undefined, "the batch proposed the team");
          assert.ok(playerProposal !== undefined, "the batch proposed the player");

          return { playerProposal, teamProposal };
        };

        const chained = await chain("MCP Chained", "MCP Chained Player");
        await review(chained.playerProposal, "approve", 400);
        const chainedTeam = await review(chained.teamProposal);
        const chainedPlayer = await review(chained.playerProposal);

        assert.equal(chainedPlayer.status, "applied", "the player applies once their team exists");

        const chainedPlayerRow = await orm.em
          .fork()
          .findOneOrFail(rosterRows.Player, { id: chainedPlayer.entityId ?? "" });

        assert.equal(
          chainedPlayerRow.team?.id,
          chainedTeam.entityId,
          "the player joined the new team",
        );

        const delta = await chain("MCP Delta", "MCP Delta Player");
        await review(delta.teamProposal, "reject");
        const afterReject = await request("GET", "/roster-proposals", undefined, staffCookie);
        assert.ok(
          !afterReject
            .json(z.object({ proposals: z.array(z.object({ id: z.string() })) }))
            .proposals.some(({ id }) => id === delta.playerProposal.proposalId),
          "rejecting a team rejects the player proposed to join it",
        );

        const created = await applied("create_player", {
          country: "FR",
          name: "MCP Roster Player",
          sourceUrl: source,
        });

        const move = (playerId: string, teamId: string, effectiveDate: string) => ({
          effectiveDate,
          playerId,
          sourceUrl: source,
          teamId,
        });

        const queued = await callTool("add_player_to_team", move(created, alpha, "2026-01-10"));
        const before = await orm.em.fork().findOneOrFail(rosterRows.Player, { id: created });
        assert.equal(before.team, null, "a pending proposal changes nothing");
        await review(queued);
        await applied("add_player_to_team", move(created, beta, "2026-10-23"));
        await applied("remove_player_from_team", {
          ...move(created, beta, "2026-10-24"),
          status: "retired",
        });

        const contracts = async (where: ContractWhere) => {
          const findResult = await orm.em.fork().find(rosterRows.Contract, where, {
            orderBy: { startDate: "asc" },
          });

          return findResult.map((contract) => [
            contract.team.id,
            contract.joinSourceUrl,
            contract.endDate && new Date(contract.endDate).toISOString().slice(0, 10),
          ]);
        };

        assert.deepEqual(await contracts({ player: created }), [
          [alpha, source, "2026-10-23"],
          [beta, source, "2026-10-24"],
        ]);

        const findOneOrFailResult3 = await orm.em
          .fork()
          .findOneOrFail(rosterRows.Player, { id: created });

        assert.equal(findOneOrFailResult3.status, "retired");
        await applied("update_team", {
          active: false,
          sourceUrl: source,
          teamId: beta,
        });
        const inactive = await callTool("add_player_to_team", move(created, beta, "2026-10-25"));
        await review(inactive, "approve", 400);
        await review(inactive, "reject");
        assert.deepEqual(
          await callTool("update_team", { active: true, teamId: beta }, toolFailure),
          {
            error: true,
          },
        );

        const twin = await applied("create_player", {
          name: "MCP Roster Twin",
          sourceUrl: source,
        });

        await applied("add_player_to_team", move(twin, alpha, "2026-09-01"));
        await applied("add_player_to_team", move(created, alpha, "2026-10-25"));

        const mergePlayers = {
          duplicateId: twin,
          entity: "player",
          keptId: created,
          sourceUrl: source,
        };

        assert.equal(await applied("merge", mergePlayers), created);
        const twinRow = await orm.em.fork().findOneOrFail(rosterRows.Player, { id: twin });
        assert.equal(twinRow.mergedInto?.id, created);
        assert.deepEqual(await contracts({ player: twin }), []);
        assert.deepEqual(await contracts({ player: created }), [
          [alpha, source, "2026-10-23"],
          [alpha, source, null],
          [beta, source, "2026-10-24"],
        ]);

        const open = await orm.em.fork().findOneOrFail(rosterRows.Contract, {
          endDate: null,
          player: created,
        });

        assert.equal(new Date(open.startDate).toISOString().slice(0, 10), "2026-09-01");
        const response70 = await request("GET", `/player/${twin}/contract`);
        assert.equal(
          response70.json(z.object({ contracts: z.array(contractBody) })).contracts.length,
          3,
          "a merged id serves the kept player sub-resources",
        );

        const response71 = await request("GET", "/player/slug/mcp-roster-twin");

        const redirected = response71.json(
          z.object({ player: z.intersection(playerBody, z.object({ team: identified })) }),
        ).player;

        assert.equal(redirected.slug, "mcp-roster-player");
        assert.equal(redirected.team.id, alpha);
        const response72 = await request("GET", "/player?name=MCP%20Roster");
        assert.deepEqual(
          response72.json(z.object({ players: z.array(identified) })).players.map(({ id }) => id),
          [created],
        );
        assert.deepEqual(await callTool("merge", mergePlayers, toolFailure), {
          error: true,
        });

        await applied("merge", {
          duplicateId: beta,
          entity: "team",
          keptId: alpha,
          sourceUrl: source,
        });
        const contractsResult = await contracts({ player: created });
        assert.deepEqual(
          contractsResult.map(([teamId]) => teamId),
          [alpha, alpha, alpha],
        );
        const response73 = await request("GET", "/team/slug/mcp-beta");
        assert.equal(response73.json(z.object({ team: identified })).team.id, alpha);
        assert.equal(await orm.em.fork().count(rosterRows.Team, { id: beta }), 1);

        const gamma = await applied("create_team", { name: "MCP Gamma", sourceUrl: source });

        const staffCoach = await applied("create_player", {
          effectiveDate: "2026-03-01",
          name: "MCP Staff Coach",
          role: "coach",
          sourceUrl: source,
          teamId: gamma,
        });

        const staffContract = await orm.em
          .fork()
          .findOneOrFail(rosterRows.Contract, { player: staffCoach });

        assert.deepEqual(
          [staffContract.team.id, staffContract.role, staffContract.endDate],
          [gamma, "coach", null],
        );

        const veteran = await applied("create_player", {
          name: "MCP Career Player",
          sourceUrl: source,
        });

        await applied("add_player_to_team", move(veteran, alpha, "2026-02-01"));

        const career = async () => {
          const callToolResult = await callTool(
            "list_contracts",
            { idOrSlug: veteran },
            z.object({ contracts: z.array(mcpContract) }),
          );

          return callToolResult.contracts.map((contract) => [
            contract.team.id,
            contract.startDate,
            contract.endDate,
            contract.role,
            contract.leaveSourceUrl,
          ]);
        };

        const stint = {
          endDate: "2025-12-31",
          playerId: veteran,
          role: "loaned",
          sourceUrl: "https://x.com/integration/status/2",
          startDate: "2024-01-01",
          teamId: gamma,
        };

        const stintId = await applied("create_contract", stint);
        assert.deepEqual(await career(), [
          [gamma, "2024-01-01", "2025-12-31", "loaned", stint.sourceUrl],
          [alpha, "2026-02-01", null, "active", null],
        ]);

        const invalidResults = await Promise.all(
          [
            { ...stint, sourceUrl: "https://liquipedia.net/rocketleague/Zen" },
            { ...stint, endDate: "2023-12-31" },
            { ...stint, endDate: "2025-02-30" },
          ].map(async (invalid) => await callTool("create_contract", invalid, toolFailure)),
        );

        for (const invalidResult of invalidResults) {
          assert.deepEqual(invalidResult, { error: true });
        }

        const conflicts: [Payload, number][] = [
          [{ ...stint, endDate: "2026-03-01", startDate: "2025-06-01", teamId: alpha }, 422],
          [{ ...stint, endDate: undefined, startDate: "2026-03-01" }, 400],
        ];

        await mapSequentially(conflicts, async ([conflicting, status]) => {
          const proposal = await callTool("create_contract", conflicting);
          await review(proposal, "approve", status);
          await review(proposal, "reject");
        });

        const correction = "https://x.com/integration/status/3";

        const revise = (changes: ContractChanges) => ({
          contractId: stintId,
          playerId: veteran,
          sourceUrl: correction,
          ...changes,
        });

        assert.equal(await applied("update_contract", revise({ endDate: "2025-11-30" })), stintId);
        const careerResult = await career();
        assert.deepEqual(careerResult[0], [
          gamma,
          "2024-01-01",
          "2025-11-30",
          "loaned",
          correction,
        ]);

        const callToolResult2 = await callTool(
          "list_contracts",
          { idOrSlug: veteran },
          z.object({ contracts: z.array(mcpContract) }),
        );

        const currentId = callToolResult2.contracts[1].id;

        const invalidChanges: ContractChanges[] = [
          { endDate: null },
          { contractId: currentId, endDate: "2026-05-01" },
        ];

        await mapSequentially(invalidChanges, async (changes) => {
          const proposal = await callTool("update_contract", revise(changes));
          await review(proposal, "approve", 400);
          await review(proposal, "reject");
        });

        assert.deepEqual(
          await callTool(
            "update_contract",
            revise({ contractId: randomUUID(), role: "benched" }),
            toolFailure,
          ),
          { error: true },
        );
        await applied("add_player_to_team", {
          ...move(veteran, alpha, "2026-06-01"),
          role: "coach",
        });
        const careerResult2 = await career();
        assert.deepEqual(careerResult2.slice(1), [
          [alpha, "2026-02-01", "2026-06-01", "active", source],
          [alpha, "2026-06-01", null, "coach", null],
        ]);

        const coach = await callTool(
          "get_player",
          {
            idOrSlug: veteran,
          },
          z.intersection(playerBody, z.object({ role: z.string() })),
        );

        assert.equal(coach.role, "coach");
        const staffMoves = await request("GET", `/transfers?player=${coach.slug}&type=staff`);
        assert.deepEqual(
          staffMoves
            .json(
              z.object({
                transfers: z.array(transferBody),
              }),
            )
            .transfers.map(({ type, date, to }) => [type, date, to?.role]),
          [["staff", "2026-06-01", "coach"]],
        );

        const startgg = "https://www.start.gg/tournament/integration/event/main";

        const scoutProposal = await callTool("create_player", {
          name: "MCP Startgg Player",
          sourceUrl: startgg,
        });

        const pendingIds = async () => {
          const callToolResult3 = await callTool(
            "list_roster_proposals",
            {},
            z.object({ proposals: z.array(identified) }),
          );

          return callToolResult3.proposals.map(({ id }) => id);
        };

        const pendingIdsResult = await pendingIds();
        assert.ok(pendingIdsResult.includes(scoutProposal.proposalId));
        const reviewResult2 = await review(scoutProposal);
        const scouted = reviewResult2.entityId;
        const pendingIdsResult2 = await pendingIds();
        assert.ok(!pendingIdsResult2.includes(scoutProposal.proposalId));
        const response74 = await request("GET", "/player/slug/mcp-startgg-player");
        assert.equal(
          response74.json(z.object({ player: z.object({ source: z.string() }) })).player.source,
          "startgg",
        );

        const callToolResult4 = await callTool(
          "search_players",
          { query: "MCP Startgg" },
          z.array(sourcedBody),
        );

        assert.deepEqual(
          callToolResult4.map(({ id, source: origin }) => [id, origin]),
          [[scouted, "startgg"]],
        );
        const callToolResult5 = await callTool("get_player", { idOrSlug: scouted }, sourcedBody);
        assert.equal(callToolResult5.source, "startgg");

        const callToolResult6 = await callTool(
          "search_players",
          { query: "MCP Roster" },
          z.array(sourcedBody),
        );

        assert.equal(callToolResult6[0].id, created);

        const scoutedTeam = await applied("create_team", {
          name: "MCP Startgg Team",
          sourceUrl: startgg,
        });

        const callToolResult7 = await callTool(
          "search_teams",
          { query: "MCP Startgg" },
          z.array(identified),
        );

        assert.equal(callToolResult7[0].id, scoutedTeam);
        const callToolResult8 = await callTool("get_team", { idOrSlug: scoutedTeam }, sourcedBody);
        assert.equal(callToolResult8.source, "startgg");

        const { TournamentParticipant: ParticipantRow } =
          await import("../src/tournament/infrastructure/competition-persistence.ts");

        const participantIds = async (tournamentId: string) => {
          const findResult2 = await orm.em
            .fork()
            .getRepository(ParticipantRow)
            .find({ tournament: tournamentId });

          return findResult2.map(({ id }) => id);
        };

        const createCup = async <T,>(tournamentSource: string, schema: z.ZodType<T>) =>
          await callTool(
            "create_tournament",
            {
              beginAt: "2026-10-20",
              endAt: "2026-10-30",
              name: `MCP ${tournamentSource} Cup`,
              source: tournamentSource,
              teamIds: [alpha, scoutedTeam],
            },
            schema,
          );

        const manualCreated = await createCup("manual", mcpCreatedTournament);
        const manualCup = manualCreated.id;
        assert.deepEqual(teamNames(manualCreated.participants), ["MCP Alpha", "MCP Startgg Team"]);

        const detail = await callTool("get_tournament", { id: manualCup }, mcpTournament);
        assert.deepEqual(
          detail.participants
            .map(({ id, team: entrant }) => [id, entrant.id, entrant.slug, entrant.name])
            .toSorted(byJoined),
          manualCreated.participants
            .map(({ id, team: entrant }) => [id, entrant.id, entrant.slug, entrant.name])
            .toSorted(byJoined),
        );
        const slugs = detail.participants.map((entrant) => entrant.team.slug);

        const bySlug = await callTool(
          "create_match",
          {
            name: "MCP manual by slug",
            teams: slugs,
            tournamentId: manualCup,
          },
          mcpMatch,
        );

        assert.deepEqual(
          bySlug.participants.map(({ id }) => id).toSorted(),
          detail.participants.map(({ id }) => id).toSorted(),
        );

        const byTeamId = await callTool(
          "create_match",
          {
            name: "MCP manual by team id",
            teams: detail.participants.map((entrant) => entrant.team.id),
            tournamentId: manualCup,
          },
          mcpMatch,
        );

        assert.equal(byTeamId.participants.length, 2);

        const byParticipant = await callTool(
          "create_match",
          {
            name: "MCP manual by participant",
            participantIds: detail.participants.map(({ id }) => id),
            tournamentId: manualCup,
          },
          mcpMatch,
        );

        assert.equal(byParticipant.participants.length, 2);
        const betaTeam = await callTool("get_team", { idOrSlug: beta }, teamBody);
        assert.deepEqual(
          await callTool(
            "create_match",
            {
              name: "MCP outsider",
              teams: [betaTeam.slug, slugs[0]],
              tournamentId: manualCup,
            },
            toolFailure,
          ),
          { error: true },
        );
        assert.deepEqual(
          await callTool(
            "create_match",
            {
              name: "MCP three sides",
              participantIds: [null],
              teams: slugs,
              tournamentId: manualCup,
            },
            toolFailure,
          ),
          { error: true },
        );
        assert.deepEqual(
          await callTool(
            "create_match",
            {
              name: "MCP missing team",
              teams: ["not-a-team", slugs[0]],
              tournamentId: manualCup,
            },
            toolFailure,
          ),
          { error: true },
        );

        const updated = await callTool(
          "update_tournament",
          {
            teamIds: [alpha, scoutedTeam],
            tournamentId: manualCup,
          },
          mcpCreatedTournament,
        );

        assert.deepEqual(
          updated.participants.map((entrant) => entrant.team.id).toSorted(),
          [alpha, scoutedTeam].toSorted(),
        );

        const callToolResult9 = await callTool("get_tournament", { id: manualCup }, mcpTournament);
        const manualMatches = callToolResult9.matches;

        assert.equal(manualMatches.length, 3);

        for (const manualMatch of manualMatches) {
          assert.deepEqual(teamNames(manualMatch.participants), ["MCP Alpha", "MCP Startgg Team"]);
        }

        const startggCreated = await createCup("startgg", mcpLimitedTournament);
        const startggCup = startggCreated.id;
        assert.equal(startggCreated.participants, undefined);

        const startggMatch = await callTool(
          "create_match",
          {
            name: "MCP startgg Final",
            participantIds: await participantIds(startggCup),
            tournamentId: startggCup,
          },
          mcpLimitedMatch,
        );

        assert.equal(startggMatch.participants, undefined);

        const startggByTeam = await callTool(
          "create_match",
          {
            name: "MCP startgg by team",
            teams: slugs,
            tournamentId: startggCup,
          },
          mcpLimitedMatch,
        );

        assert.equal(startggByTeam.participants, undefined);
        assert.deepEqual(await callTool("get_tournament", { id: startggCup }, toolFailure), {
          error: true,
        });

        const callToolResult10 = await callTool(
          "get_tournaments",
          { limit: 100 },
          z.array(identified),
        );

        const listed = new Set(callToolResult10.map(({ id }) => id));

        assert.ok(listed.has(manualCup));
        assert.ok(!listed.has(startggCup));

        const matchListings = await Promise.all(
          ["live", "upcoming", "results"].map(
            async (status) =>
              await callTool(
                "get_matches",
                { status },
                z.intersection(counted, z.object({ matches: z.array(identified) })),
              ),
          ),
        );

        for (const listing of matchListings) {
          assert.equal(
            listing.total,
            listing.matches.length,
            "start.gg rows are excluded before counting",
          );
        }

        await callTool("get_tournaments", {}, z.array(z.unknown()));
        await verifyStreamProposals({ callTool, match, request, review, staffCookie, tournament });
        await verifyLineupProposals({
          callTool,
          match,
          player,
          request,
          review,
          staffCookie,
          tournament,
          ...lineupFixtures,
        });
        await verifyTeamAliasProposals({ callTool, request, review, ...aliasFixtures });
        await request("DELETE", `/mcp/connections/${rosterClient}`, undefined, staffCookie, 204);
      });

      await check("roster merges move every reference and release the PandaScore id", async () => {
        const { RosterMergeService } =
          await import("../src/roster/application/roster-merge.service.ts");

        const { ConflictError } = await import("../src/common/domain/errors/conflict-error.ts");

        const { TournamentParticipant, PlayerAward, Match } =
          await import("../src/tournament/infrastructure/competition-persistence.ts");

        const merges = app.get(RosterMergeService);

        const merge = async <T,>(
          work: (service: InstanceType<typeof RosterMergeService>) => Promise<T>,
        ) => await RequestContext.create(orm.em.fork(), async () => await work(merges));

        const newTeam = async (
          name: string,
          props: { mergedInto?: string; pandascoreId?: number } = {},
        ) =>
          await insert((em, id) =>
            em.create(rosterRows.Team, { id, name, slug: slug(name), ...props }, { partial: true }),
          );

        const newPlayer = async (
          name: string,
          props: { team?: string; pandascoreId?: number; mergedInto?: string } = {},
        ) =>
          await insert((em, id) =>
            em.create(
              rosterRows.Player,
              { id, name, slug: slug(name), ...props },
              { partial: true },
            ),
          );

        const newContract = async (
          playerId: string,
          teamId: string,
          startDate: string,
          endDate: string | null = null,
        ) =>
          await insert((em, id) =>
            em.create(
              rosterRows.Contract,
              {
                endDate: endDate === null ? null : new Date(endDate),
                id,
                player: playerId,
                startDate: new Date(startDate),
                team: teamId,
              },
              { partial: true },
            ),
          );

        const newPhoto = async (playerId: string, url: string) =>
          await insert((em, id) =>
            em.create(rosterRows.PlayerPhoto, { id, player: playerId, url }, { partial: true }),
          );

        const newCup = async (name: string, teamIds: string[]) => {
          const response75 = await request(
            "POST",
            "/tournaments",
            { name, teamIds },
            staffCookie,
            201,
          );

          const { id, participants } = response75.json(
            z.object({ tournament: tournamentBody }),
          ).tournament;

          return {
            id,
            participantOf: (teamId: string) => {
              const entry = participants.find((candidate) => candidate.team.id === teamId);
              assert.ok(entry, "the team has a participant entry");

              return entry.id;
            },
          };
        };

        const addMembers = async (participantId: string, ...playerIds: string[]) => {
          const em = orm.em.fork();

          const participant = await em.findOneOrFail(
            TournamentParticipant,
            { id: participantId },
            { populate: ["players"] },
          );

          for (const id of playerIds) {
            participant.players.add(em.getReference(rosterRows.Player, id));
          }

          await em.flush();
        };

        const members = async (participantId: string) => {
          const findOneOrFailResult4 = await orm.em
            .fork()
            .findOneOrFail(TournamentParticipant, { id: participantId }, { populate: ["players"] });

          return findOneOrFailResult4.players
            .getItems()
            .map(({ id }) => id)
            .toSorted();
        };

        const award = async (
          cup: Identified,
          participantId: string,
          playerId: string,
          awardType: string,
        ) =>
          await request(
            "POST",
            `/tournaments/${cup.id}/awards`,
            { awardType, participantId, playerId },
            staffCookie,
            201,
          );

        const awardsOf = async (playerId: string) => {
          const findResult3 = await orm.em
            .fork()
            .getRepository(PlayerAward)
            .find({ player: playerId });

          return findResult3.map((row) => row.awardType).toSorted();
        };

        const photosOf = async (playerId: string) => {
          const findResult4 = await orm.em
            .fork()
            .getRepository(rosterRows.PlayerPhoto)
            .find({ player: playerId });

          return findResult4.map((row) => row.url).toSorted(byText);
        };

        const contractsOf = async (where: ContractWhere) => {
          const findResult5 = await orm.em
            .fork()
            .find(rosterRows.Contract, where, { orderBy: { startDate: "asc" } });

          return findResult5.map((row) => [row.team.id, day(row.startDate), day(row.endDate)]);
        };

        const playerRow = async (id: string) =>
          await orm.em.fork().findOneOrFail(rosterRows.Player, { id });

        const teamRow = async (id: string) =>
          await orm.em.fork().findOneOrFail(rosterRows.Team, { id });

        const playerTeam = async (id: string) => {
          const row = await orm.em
            .fork()
            .findOneOrFail(rosterRows.Player, { id }, { populate: ["team"] });

          assert.ok(row.team, "the player has a team");

          return row.team.id;
        };

        const participantTeam = async (id: string) => {
          const row = await orm.em
            .fork()
            .findOneOrFail(TournamentParticipant, { id }, { populate: ["team"] });

          assert.ok(row.team, "the participant has a team");

          return row.team.id;
        };

        const alpha = await newTeam("Reference Alpha");
        const beta = await newTeam("Reference Beta");
        const kept = await newPlayer("Reference Kept", { team: alpha });

        const duplicate = await newPlayer("Reference Duplicate", {
          pandascoreId: 77_001,
          team: alpha,
        });

        const redirected = await newPlayer("Reference Redirected", { mergedInto: duplicate });
        await newContract(kept, alpha, "2026-03-01");
        await newContract(duplicate, alpha, "2026-01-15");
        await newContract(duplicate, beta, "2024-01-01", "2024-12-31");
        await newPhoto(kept, "https://example.test/reference-kept.jpg");
        await newPhoto(duplicate, "https://example.test/reference-duplicate-1.jpg");
        await newPhoto(duplicate, "https://example.test/reference-duplicate-2.jpg");
        const soloCup = await newCup("Reference Solo Cup", [alpha, beta]);
        const sharedCup = await newCup("Reference Shared Cup", [alpha, beta]);
        const soloEntry = soloCup.participantOf(alpha);
        const sharedEntry = sharedCup.participantOf(alpha);
        await addMembers(soloEntry, duplicate);
        await addMembers(sharedEntry, kept, duplicate);
        await award(soloCup, soloEntry, duplicate, "mvp");
        await award(sharedCup, sharedEntry, duplicate, "defensive_mvp");

        await merge(async (service) => await service.mergePlayers(kept, duplicate));

        const keptRow = await playerRow(kept);
        assert.equal(keptRow.pandascoreId, 77_001, "the kept player takes the freed PandaScore id");
        assert.equal(keptRow.source, "pandascore");
        const duplicateRow = await playerRow(duplicate);
        assert.equal(duplicateRow.pandascoreId, null);
        assert.equal(await redirectOf(rosterRows.Player, duplicate), kept);
        assert.equal(
          await redirectOf(rosterRows.Player, redirected),
          kept,
          "merged_into chains are repointed",
        );
        assert.deepEqual(await contractsOf({ player: duplicate }), []);
        assert.deepEqual(
          await contractsOf({ player: kept }),
          [
            [beta, "2024-01-01", "2024-12-31"],
            [alpha, "2026-01-15", null],
          ],
          "duplicate open contracts collapse onto the earlier start date",
        );
        assert.deepEqual(await photosOf(duplicate), []);
        assert.deepEqual(await photosOf(kept), [
          "https://example.test/reference-duplicate-1.jpg",
          "https://example.test/reference-duplicate-2.jpg",
          "https://example.test/reference-kept.jpg",
        ]);
        assert.deepEqual(await awardsOf(duplicate), []);
        assert.deepEqual(await awardsOf(kept), ["defensive_mvp", "mvp"]);
        assert.deepEqual(await members(soloEntry), [kept]);
        assert.deepEqual(await members(sharedEntry), [kept], "no duplicate membership");

        const keeper = await newTeam("Reference Keeper");
        const dropped = await newTeam("Reference Dropped", { pandascoreId: 77_002 });
        const opponent = await newTeam("Reference Opponent");
        const redirectedTeam = await newTeam("Reference Redirected Team", { mergedInto: dropped });
        const first = await newPlayer("Reference Squad One", { team: dropped });
        const second = await newPlayer("Reference Squad Two", { team: keeper });
        await newContract(first, dropped, "2026-02-01");
        await newContract(first, keeper, "2026-04-01");
        await newContract(second, dropped, "2023-01-01", "2023-12-31");
        const droppedCup = await newCup("Reference Dropped Cup", [dropped, opponent]);
        const keeperCup = await newCup("Reference Keeper Cup", [keeper, opponent]);
        const droppedEntry = droppedCup.participantOf(dropped);

        await merge(async (service) => await service.mergeTeams(keeper, dropped));

        const teamRowResult = await teamRow(dropped);
        assert.equal(teamRowResult.active, false);
        assert.equal(teamRowResult.pandascoreId, null);
        const keeperRow = await teamRow(keeper);
        assert.equal(keeperRow.pandascoreId, 77_002, "the kept team takes the freed PandaScore id");
        assert.equal(await redirectOf(rosterRows.Team, dropped), keeper);
        assert.equal(
          await redirectOf(rosterRows.Team, redirectedTeam),
          keeper,
          "merged_into chains are repointed",
        );
        assert.deepEqual(await contractsOf({ team: dropped }), []);
        assert.deepEqual(await contractsOf({ player: first }), [[keeper, "2026-02-01", null]]);
        assert.deepEqual(await contractsOf({ player: second }), [
          [keeper, "2023-01-01", "2023-12-31"],
        ]);

        const playerTeams = await Promise.all(
          [first, second].map(async (id) => await playerTeam(id)),
        );

        for (const owner of playerTeams) {
          assert.equal(owner, keeper);
        }

        assert.equal(await participantTeam(droppedEntry), keeper);
        assert.equal(await participantTeam(keeperCup.participantOf(keeper)), keeper);
        assert.equal(await participantTeam(droppedCup.participantOf(opponent)), opponent);

        const sql = async (query: string, params: readonly unknown[]) =>
          await orm.em.fork().execute(query, [...params]);

        const idRows = z.array(z.object({ id: z.string() }));

        const global = await newTeam("Reference All Gamers Global");
        const allGamers = await newTeam("Reference All Gamers");
        const rival = await newTeam("Reference Rival");
        const joyo = await newPlayer("Reference Joyo");
        const archie = await newPlayer("Reference archie");
        const oaly = await newPlayer("Reference Oaly");
        const sharedStage = await newCup("Reference Shared Stage", [allGamers, global, rival]);
        const keptEntry = sharedStage.participantOf(allGamers);
        const sourceEntry = sharedStage.participantOf(global);
        const rivalEntry = sharedStage.participantOf(rival);
        await addMembers(sourceEntry, joyo, archie, oaly);
        await award(sharedStage, sourceEntry, joyo, "mvp");

        const placeEntry = async (id: string, placement: number) => {
          const em = orm.em.fork();
          const row = await em.findOneOrFail(TournamentParticipant, { id });
          row.placement = placement;
          await em.flush();
        };

        await placeEntry(keptEntry, 2);
        await placeEntry(sourceEntry, 3);

        await sql(
          `insert into "tournament_prize" ("tournament_id", "team_id", "placement", "amount", "currency")
          values (?, ?, 3, 500, 'USD')`,
          [sharedStage.id, global],
        );

        const response79 = await request(
          "POST",
          `/tournaments/${sharedStage.id}/matches`,
          { name: "Reference Shared Match", participantIds: [sourceEntry, rivalEntry] },
          staffCookie,
          201,
        );

        const sharedMatch = response79.json(z.object({ match: identified })).match;

        await request(
          "PUT",
          `/tournaments/matches/${sharedMatch.id}/lineups`,
          { lineups: [{ participantId: sourceEntry, playerIds: [joyo, archie, oaly] }] },
          staffCookie,
        );

        const game = randomUUID();

        await sql(
          `insert into "match_game" ("id", "match_id", "number", "blue_participant_id", "orange_participant_id")
          values (?, ?, 1, ?, ?)`,
          [game, sharedMatch.id, sourceEntry, rivalEntry],
        );
        await sql(
          `insert into "match_result" ("id", "match_id", "participant_id", "score") values (?, ?, ?, 3)`,
          [randomUUID(), sharedMatch.id, sourceEntry],
        );

        const winMatch = async (matchId: string, participantId: string) => {
          const em = orm.em.fork();
          const row = await em.findOneOrFail(Match, { id: matchId });
          row.winner = em.getReference(TournamentParticipant, participantId);
          await em.flush();
        };

        await winMatch(sharedMatch.id, sourceEntry);

        const { transfer } = await merge(
          async (service) => await service.mergeTeams(allGamers, global),
        );

        assert.deepEqual(transfer, {
          stages: [
            {
              awards: 1,
              carried: ["prize", "roster"],
              matches: 1,
              tournamentId: sharedStage.id,
            },
          ],
        });

        const stageEntries = await orm.em
          .fork()
          .find(
            TournamentParticipant,
            { team: { $in: [allGamers, global] }, tournament: sharedStage.id },
            { populate: ["players"] },
          );

        assert.deepEqual(
          stageEntries.map(({ id }) => id),
          [keptEntry],
          "one participation remains on the shared stage",
        );
        assert.deepEqual(await members(keptEntry), [joyo, archie, oaly].toSorted());
        assert.equal(stageEntries[0]?.placement, 2, "the kept placement wins a conflict");

        const keptAwards = await orm.em
          .fork()
          .find(PlayerAward, { tournament: sharedStage.id }, { populate: ["participant"] });

        assert.deepEqual(
          keptAwards.map(({ participant }) => participant.id),
          [keptEntry],
        );

        assert.deepEqual(
          idRows.parse(
            await sql(
              `select "team_id" as "id" from "tournament_prize" where "tournament_id" = ?`,
              [sharedStage.id],
            ),
          ),
          [{ id: allGamers }],
        );

        const movedMatch = await orm.em
          .fork()
          .findOneOrFail(Match, { id: sharedMatch.id }, { populate: ["participants", "results"] });

        assert.deepEqual(
          movedMatch.participants.getItems().map(({ id }) => id),
          [keptEntry, rivalEntry],
          "the match keeps its side order",
        );
        assert.equal(movedMatch.winner?.id, keptEntry);
        assert.deepEqual(
          movedMatch.results.getItems().map(({ participant }) => participant.id),
          [keptEntry],
        );

        assert.deepEqual(
          z
            .array(z.object({ blue: z.string(), orange: z.string() }))
            .parse(
              await sql(
                `select "blue_participant_id" as "blue", "orange_participant_id" as "orange" from "match_game" where "id" = ?`,
                [game],
              ),
            ),
          [{ blue: keptEntry, orange: rivalEntry }],
        );

        const response80 = await request(
          "GET",
          `/tournaments/matches/${sharedMatch.id}/lineups`,
          undefined,
          staffCookie,
        );

        assert.deepEqual(
          response80
            .json(
              z.object({
                lineups: z.array(
                  z.looseObject({
                    participantId: z.string(),
                    players: z.array(identified),
                  }),
                ),
              }),
            )
            .lineups.map(({ participantId, players }) => [
              participantId,
              players.map(({ id }) => id).toSorted(),
            ]),
          [[keptEntry, [joyo, archie, oaly].toSorted()]],
        );

        const twinOne = await newTeam("Reference Twin One");
        const twinTwo = await newTeam("Reference Twin Two");
        const twinCup = await newCup("Reference Twin Cup", [twinOne, twinTwo]);

        const response81 = await request(
          "POST",
          `/tournaments/${twinCup.id}/matches`,
          {
            name: "Reference Twin Final",
            participantIds: [twinCup.participantOf(twinOne), twinCup.participantOf(twinTwo)],
          },
          staffCookie,
          201,
        );

        const twinMatch = response81.json(z.object({ match: identified })).match;

        await assert.rejects(
          merge(async (service) => await service.mergeTeams(twinOne, twinTwo)),
          (error) =>
            error instanceof ConflictError &&
            error.message.includes(`Reference Twin Final ${twinMatch.id}`),
          "teams that played each other cannot merge",
        );
        assert.equal(await participantTeam(twinCup.participantOf(twinTwo)), twinTwo);
        assert.equal(await redirectOf(rosterRows.Team, twinTwo), null);
      });

      await check(
        "forum topics, post translations, cooldown, recent activity and deletion",
        async () => {
          const response78 = await request("GET", "/forum");

          const overview = response78.json(
            z.object({ topics: z.array(identified), totalTopics: z.number() }),
          );

          assert.equal(overview.totalTopics, 4);
          const id = randomUUID();

          const creation = await request(
            "POST",
            "/posts",
            {
              content: "Forum content",
              id,
              title: "Integration Discussion",
              topicId: overview.topics[0].id,
              translations: [
                {
                  content: "Contenu français",
                  locale: "fr-FR",
                  title: "Discussion intégration",
                },
              ],
            },
            staffCookie,
            201,
          );

          const createdLocation = creation.json(
            z.object({ publicId: z.number(), slug: z.string() }),
          );

          const response79 = await request("GET", `/posts/${id}`);
          const created = response79.json(z.object({ post: postBody })).post;

          assert.equal(created.title, "Integration Discussion");
          assert.ok(
            Number.isInteger(created.publicId) && created.publicId > 0,
            "post has a public id",
          );
          assert.equal(created.slug, "integration-discussion");
          assert.deepEqual(createdLocation, {
            publicId: created.publicId,
            slug: created.slug,
          });

          const response80 = await request("GET", `/posts/${created.publicId}`);
          const byPublicId = response80.json(z.object({ post: postBody })).post;

          assert.equal(byPublicId.id, id);
          const response81 = await request("GET", `/posts/${created.publicId + 1000}`);
          assert.equal(response81.json(z.object({ post: z.null() })).post, null);
          await request("GET", "/posts/not-a-post", undefined, undefined, 404);

          const response82 = await request("GET", `/posts/${id}`, undefined, undefined, 200, {
            "accept-language": "fr-FR",
          });

          assert.equal(
            response82.json(z.object({ post: postBody })).post.title,
            "Discussion intégration",
          );
          const response83 = await request("GET", "/posts/creation-status", undefined, staffCookie);
          assert.equal(response83.json(z.object({ canCreate: z.boolean() })).canCreate, false);

          const response84 = await request("GET", "/forum/preview");

          const {
            recentPosts: [preview],
          } = response84.json(z.object({ recentPosts: z.array(postBody) }));

          assert.equal(preview.id, id);
          assert.equal(preview.publicId, created.publicId);
          assert.equal(preview.slug, "integration-discussion");

          const response85 = await request("GET", "/posts");

          const listedPost = response85
            .json(z.object({ posts: z.array(postBody) }))
            .posts.find((post) => post.id === id);

          assert.ok(listedPost, "the post is listed");
          assert.equal(listedPost.publicId, created.publicId);
          assert.equal(listedPost.slug, "integration-discussion");
          await request("DELETE", `/posts/${id}`, undefined, memberCookie, 403);
          await request("DELETE", `/posts/${id}`, undefined, staffCookie, 204);
          const response86 = await request("GET", `/posts/${id}`);
          assert.equal(response86.json(z.object({ post: z.null() })).post, null);
        },
      );

      await check(
        "daily AirRiddle persistence and exact guess use the real player store",
        async () => {
          const response87 = await request("GET", "/air-riddle/today");
          const today = response87.json(z.object({ length: z.number() }));

          const { playerName } = await orm.em
            .fork()
            .findOneOrFail(AirRiddle, { id: { $ne: null } }, { orderBy: { createdAt: "desc" } });

          assert.equal(today.length, playerName.length);

          const response88 = await request(
            "POST",
            "/air-riddle/guess",
            { guess: playerName, last: true },
            undefined,
            201,
          );

          const guessed = response88.json(
            z.object({
              answer: z.object({ name: z.string(), player: z.object({ slug: z.string() }) }),
              results: z.array(z.unknown()),
            }),
          );

          assert.equal(guessed.answer.name, playerName);
          assert.equal(guessed.results.length, playerName.length);
          const response89 = await request("GET", "/air-riddle/today");
          assert.equal(response89.json(z.object({ length: z.number() })).length, today.length);
        },
      );

      let competition: Awaited<ReturnType<typeof verifyCompetitionImport>>;
      await check(
        "competition import preserves player identity, current membership, local artwork and bracket history",
        async () => {
          competition = await verifyCompetitionImport({
            RequestContext,
            app,
            orm,
            request,
            staffCookie,
          });
        },
      );
      await check(
        "player awards enforce roster membership, staff authorization, uniqueness and revocation",
        async () => {
          await verifyPlayerAwards({
            competition,
            memberCookie,
            outsiderPlayerId: player.id,
            request,
            staffCookie,
          });
        },
      );

      await check(
        "match stats keep one game per Ballchasing replay and number, save players atomically, follow player merges and track imports",
        async () => {
          await verifyMatchStats({ app, competition, memberCookie, orm, request, staffCookie });
        },
      );

      await check(
        "1v1 tournaments take existing players as participants, with matches, scores and stats and no team",
        async () => {
          await verifyPlayerTournaments({
            RequestContext,
            app,
            memberCookie,
            orm,
            request,
            staffCookie,
          });
        },
      );

      await check(
        "stages link their matches into a bracket and a PandaScore bracket correction needs an accepted source",
        async () => {
          await verifyManualBrackets({ competition, memberCookie, request, staffCookie });
        },
      );

      await check(
        "staff draw a 24-team double elimination with byes match by match before its teams are known",
        async () => {
          await verifyDoubleEliminationBracket({ competition, request, staffCookie });
        },
      );

      await check(
        "staff delete a double elimination stage and a multi-stage event with all their data, keep players, teams, contracts and the league, and lift the PandaScore exclusion",
        async () => {
          await verifyStageDeletion({ memberCookie, orm, request, staffCookie });
        },
      );

      await check(
        "staff link a PandaScore stage to the manual stage it duplicated: matches pair by teams and round, keep the site's sides and bracket links, and the duplicate and its event go without an exclusion",
        async () => {
          await verifyPandascoreLink({ RequestContext, app, orm, request, staffCookie });
        },
      );

      await check(
        "on this day reads titles, bracket finals and transfers on the Paris day without start.gg",
        async () => {
          await verifyOnThisDay({ memberCookie, orm, request, staffCookie });
        },
      );

      await check(
        "records count event titles, win streaks and young champions by venue without start.gg",
        async () => {
          await verifyRecords({ orm, redis, request, staffCookie });
        },
      );

      await check(
        "the world ranking follows the players to their team and applies the weights staff edit",
        async () => {
          await verifyRanking({ memberCookie, orm, request, staffCookie });
        },
      );

      await check(
        "the content version changes with every committed public write, whatever wrote it, and only then",
        async () => {
          await verifyContentVersion({ RequestContext, app, orm, request, staffCookie });
        },
      );

      await check(
        "competition sync files stages under the right event and links manual counterparts in SQL",
        async () => {
          await verifyCompetitionSyncLookups({ RequestContext, app, orm, request, staffCookie });
        },
      );

      await check(
        "redistributable scope drops start.gg matches and earnings from lists in SQL",
        async () => {
          await verifyRedistributableScope({ RequestContext, app, orm, request, staffCookie });
        },
      );

      await check(
        "PandaScore player import adopts legacy slugs and never relabels start.gg rows",
        async () => {
          await verifyPandascoreAdoption({ RequestContext, app, orm, request, staffCookie });
        },
      );

      await check(
        "sitemap lists public entities and leaves out merged, empty, canceled and TBD rows",
        async () => {
          await verifySitemap({ app, orm, request, tournament });
        },
      );

      await check("random player draws only players that were not merged away", async () => {
        const { PlayerService } = await import("../src/roster/application/player.service.ts");
        const players = app.get(PlayerService);

        const merged = await orm.em
          .fork()
          .getRepository(rosterRows.Player)
          .find({ mergedInto: { $ne: null } });

        assert.ok(merged.length > 0, "the merge scenarios left redirect rows behind");
        const mergedIds = new Set(merged.map(({ id }) => id));

        const draws = await Promise.all(
          Array.from(
            { length: 40 },
            async () =>
              await RequestContext.create(
                orm.em.fork(),
                async () => await players.getRandomPlayer(),
              ),
          ),
        );

        for (const drawn of draws) {
          assert.ok(
            drawn && !mergedIds.has(drawn.id),
            "a redirect row was drawn as a random player",
          );
        }
      });

      await check("search projections and real PostgreSQL/Redis health", async () => {
        const { Tournament } =
          await import("../src/tournament/infrastructure/persistence/tournament.entity.ts");

        const winnerId = tournament.participants[0].id;
        await orm.em.fork().nativeUpdate(Tournament, { id: tournament.id }, { winner: winnerId });

        const response90 = await request(
          "GET",
          "/search?q=Integration+Cup&type=tournament&limit=15&offset=0",
        );

        const crowned = response90.json(
          z.object({
            tournaments: z.array(
              z.intersection(
                identified,
                z.object({ winner: z.union([identified, z.null()]).optional() }),
              ),
            ),
          }),
        );

        assert.equal(crowned.tournaments.find((t) => t.id === tournament.id)?.winner?.id, winnerId);

        const crownedTeam = tournament.participants[0].team.id;

        const teamStages = await RequestContext.create(
          orm.em.fork(),
          async () =>
            await app.get<TournamentQueries>(TOURNAMENT_QUERIES).getTournamentsByTeam(crownedTeam),
        );

        assert.equal(
          teamStages.find((t) => t.id === tournament.id)?.winner?.id,
          winnerId,
          "a stage won by the team's own entry lost its winner",
        );

        const response91 = await request("GET", "/search?q=Integration&type=all&limit=20&offset=0");

        const found = response91.json(
          z.object({
            players: z.array(identified),
            teams: z.array(identified),
            tournaments: z.array(identified),
          }),
        );

        assert.ok(found.players.some((p) => p.id === player.id));
        assert.ok(found.teams.some((t) => t.id === team.id));
        assert.ok(found.tournaments.some((t) => t.id === tournament.id));

        const eventSearch = await request("GET", "/search?q=integration+cup&type=event&limit=5");
        const { events } = eventSearch.json(z.object({ events: z.array(identified) }));
        const { event } = await orm.em.fork().findOneOrFail(Tournament, tournament.id);

        assert.ok(events.some(({ id }) => id === event.id));
        const response92 = await request("GET", "/health/live");
        assert.equal(response92.json(z.object({ status: z.string() })).status, "ok");

        const response93 = await request("GET", "/health/ready");

        const ready = response93.json(
          z.object({
            info: z.object({
              postgres: z.object({ status: z.string() }),
              redis: z.object({ status: z.string() }),
            }),
            status: z.string(),
          }),
        );

        assert.equal(ready.status, "ok");
        assert.equal(ready.info.postgres.status, "up");
        assert.equal(ready.info.redis.status, "up");
      });
      process.stdout.write(`Integration verification passed (${results.length} scenarios).\n`);
    } catch (error) {
      failures.push(
        new Error(`Integration failed after ${results.length} scenarios`, {
          cause: error,
        }),
      );
    } finally {
      const closed = await Promise.allSettled([redisClient?.quit(), application?.close()]);

      for (const result of closed) {
        if (result.status === "rejected") {
          failures.push(result.reason);
        }
      }

      for (const name of containers.toReversed()) {
        try {
          docker("rm", "--force", name);
        } catch (error) {
          failures.push(new Error(`Cleanup failed for ${name}`, { cause: error }));
        }
      }
    }

    if (failures.length === 1) {
      throw failures[0];
    }

    if (failures.length > 1) {
      throw new AggregateError(failures, "Integration verification failed");
    }
  }, 120_000);
});
