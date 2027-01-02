import assert from "node:assert/strict";
import { z } from "zod";
import type { Application, Orm, Request, RequestContextType } from "./support.mts";
import { importedStage } from "./support.mts";

export interface ContentVersionContext {
  app: Application;
  orm: Orm;
  request: Request;
  staffCookie: string;
  RequestContext: RequestContextType;
}

const UNTRACKED_TABLES = [
  "account",
  "air_riddle",
  "content_change",
  "event_ballchasing_group",
  "image",
  "jwks",
  "match_game_exclusion",
  "match_stats_import",
  "mikro_orm_migrations",
  "news_note",
  "oauth_access_token",
  "oauth_client",
  "oauth_client_assertion",
  "oauth_client_resource",
  "oauth_consent",
  "oauth_refresh_token",
  "oauth_resource",
  "pandascore_exclusion",
  "pickem_choice",
  "replay_analysis",
  "reply_notification",
  "reply_report",
  "roster_proposal",
  "session",
  "verification",
];

const tableRows = z.array(z.object({ table: z.string(), tracked: z.boolean() }));

export const verifyContentVersion = async ({
  app,
  orm,
  request,
  staffCookie,
  RequestContext,
}: ContentVersionContext) => {
  const sql = async (query: string, params: (string | number)[] = []) =>
    await orm.em.fork().getConnection().execute(query, params);

  const version = async () => {
    const response = await request("GET", "/content-version");

    assert.equal(response.headers["cache-control"], "no-store");

    return response.json(z.object({ version: z.string() })).version;
  };

  const tables = tableRows.parse(
    await sql(
      `select "c"."relname" as "table", exists (
        select 1 from "pg_trigger" "t" where "t"."tgrelid" = "c"."oid" and "t"."tgname" = 'content_change'
      ) as "tracked"
      from "pg_class" "c"
      where "c"."relkind" = 'r' and "c"."relnamespace" = 'public'::regnamespace
      order by "c"."relname"`,
    ),
  );

  assert.deepEqual(
    tables.filter(({ tracked }) => !tracked).map(({ table }) => table),
    UNTRACKED_TABLES,
    "a table either bumps the content version or is listed as untracked here",
  );

  const initial = await version();
  assert.equal(await version(), initial, "a read leaves the version alone");

  const created = await request("POST", "/team", { name: "Versioned Team" }, staffCookie, 201);
  const { team } = created.json(z.object({ team: z.object({ id: z.string() }) }));
  const afterCreate = await version();
  assert.notEqual(afterCreate, initial, "a committed write changes the version");

  await sql(`update "team" set "name" = "name" where "id" = ?`, [team.id]);
  assert.equal(await version(), afterCreate, "an update that changes nothing is ignored");

  await sql(`update "team" set "name" = 'Versioned Team II' where "id" = ?`, [team.id]);
  const afterRawUpdate = await version();
  assert.notEqual(afterRawUpdate, afterCreate, "a write outside the ORM changes the version");

  await assert.rejects(
    orm.em.fork().transactional(async (em) => {
      await em
        .getConnection()
        .execute(
          `update "team" set "name" = 'Rolled Back' where "id" = ?`,
          [team.id],
          "run",
          em.getTransactionContext(),
        );

      throw new Error("roll back");
    }),
    /roll back/u,
  );
  assert.equal(await version(), afterRawUpdate, "a rolled back write is ignored");

  const { CompetitionSyncService } =
    await import("../../src/tournament/application/sync/competition-sync.service.ts");

  const sync = app.get(CompetitionSyncService);
  const home = { name: "Versioned Home", pandascoreId: 9711, slug: "versioned-home" };
  const away = { name: "Versioned Away", pandascoreId: 9712, slug: "versioned-away" };

  const tournamentCommand = {
    beginAt: new Date("2026-03-01T10:00:00Z"),
    country: "FR",
    endAt: new Date("2026-03-02T20:00:00Z"),
    expectedRoster: [
      {
        players: [
          { name: "Versioned One", nationality: "FR", pandascoreId: 9721, slug: "versioned-one" },
        ],
        team: home,
      },
      {
        players: [
          { name: "Versioned Two", nationality: "BR", pandascoreId: 9722, slug: "versioned-two" },
        ],
        team: away,
      },
    ],
    hasBracket: true,
    league: {
      name: "Versioned League",
      pandascoreId: 9731,
      slug: "versioned-league",
      url: "https://example.test/versioned-league",
    },
    name: "Versioned Cup",
    pandascoreId: 9741,
    serie: { fullName: "Versioned Split", pandascoreId: 9751, year: 2026 },
    winnerPandascoreTeamId: home.pandascoreId,
  };

  const semiFinal = {
    beginAt: new Date("2026-03-01T18:00:00Z"),
    endAt: new Date("2026-03-01T19:00:00Z"),
    forfeit: false,
    name: "Versioned Semi-final",
    numberOfGames: 5,
    officialStreams: [],
    opponentPandascoreIds: [home.pandascoreId, away.pandascoreId],
    opponentSlugs: [home.slug, away.slug],
    pandascoreId: 9760,
    previousMatches: [],
    results: [
      { score: 3, teamPandascoreId: home.pandascoreId },
      { score: 0, teamPandascoreId: away.pandascoreId },
    ],
    slug: "versioned-semi-final",
    status: "finished",
    tournamentPandascoreId: tournamentCommand.pandascoreId,
    winnerPandascoreTeamId: home.pandascoreId,
  };

  const match = {
    beginAt: new Date("2026-03-02T18:00:00Z"),
    endAt: new Date("2026-03-02T19:00:00Z"),
    forfeit: false,
    name: "Versioned Final",
    numberOfGames: 5,
    officialStreams: [{ language: "en", main: true, url: "https://twitch.tv/versioned" }],
    opponentPandascoreIds: [home.pandascoreId, away.pandascoreId],
    opponentSlugs: [home.slug, away.slug],
    pandascoreId: 9761,
    previousMatches: [{ matchPandascoreId: semiFinal.pandascoreId, type: "winner" as const }],
    results: [
      { score: 3, teamPandascoreId: home.pandascoreId },
      { score: 1, teamPandascoreId: away.pandascoreId },
    ],
    slug: "versioned-final",
    status: "finished",
    tournamentPandascoreId: tournamentCommand.pandascoreId,
    winnerPandascoreTeamId: home.pandascoreId,
  };

  const importStage = async () =>
    await RequestContext.create(orm.em.fork(), async () =>
      importedStage(await sync.upsertTournament(tournamentCommand, [semiFinal, match])),
    );

  await importStage();
  const afterImport = await version();
  assert.notEqual(afterImport, afterRawUpdate, "an import changes the version");

  assert.deepEqual(
    await sql(
      `select count(*)::int as "links" from "bracket_link" "l"
      join "match" "m" on "m"."id" = "l"."match_id" where "m"."pandascore_id" = ?`,
      [match.pandascoreId],
    ),
    [{ links: 1 }],
  );

  await importStage();
  assert.equal(await version(), afterImport, "a sync that finds nothing new leaves the version");

  await RequestContext.create(orm.em.fork(), async () =>
    importedStage(
      await sync.upsertTournament(tournamentCommand, [
        semiFinal,
        {
          ...match,
          results: [
            { score: 4, teamPandascoreId: home.pandascoreId },
            { score: 1, teamPandascoreId: away.pandascoreId },
          ],
        },
      ]),
    ),
  );
  assert.notEqual(await version(), afterImport, "a synced score changes the version");
};
