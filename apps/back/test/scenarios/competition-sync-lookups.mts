import assert from "node:assert/strict";
import { z } from "zod";
import type { UpsertTournamentCommand } from "../../src/tournament/application/feed.ts";
import { verifyCountries } from "./countries.mts";
import { mapSequentially } from "../../src/common/application/sequentially.ts";
import { byText, importedStage } from "./support.mts";
import type { Application, Orm, Payload, Request, RequestContextType } from "./support.mts";

const idRef = z.object({ id: z.string() });

const stageView = z.looseObject({
  event: z.looseObject({ name: z.string(), slug: z.string() }),
  id: z.string(),
  league: idRef,
  source: z.string(),
});

const stageBody = z.object({ tournament: stageView });

type StageView = z.infer<typeof stageView>;

type IdRef = z.infer<typeof idRef>;

export interface CompetitionSyncContext {
  app: Application;
  orm: Orm;
  request: Request;
  staffCookie: string;
  RequestContext: RequestContextType;
}

export const verifyCompetitionSyncLookups = async ({
  app,
  orm,
  request,
  staffCookie,
  RequestContext,
}: CompetitionSyncContext) => {
  const { CompetitionSyncService } =
    await import("../../src/tournament/application/sync/competition-sync.service.ts");

  const sync = app.get(CompetitionSyncService);

  const run = <T,>(work: () => T) => RequestContext.create(orm.em.fork(), work);

  const league = { name: "Lookup League", pandascoreId: 9701, slug: "lookup-league" };

  const upsert = async (command: Omit<UpsertTournamentCommand, "league">) =>
    await run(async () => importedStage(await sync.upsertTournament({ league, ...command })));

  const view = async (id: string) => {
    const response2 = await request("GET", `/tournaments/${id}`);

    return response2.json(stageBody).tournament;
  };

  const eventSlugOf = async (tournament: IdRef) => {
    const viewResult = await view(tournament.id);

    return viewResult.event.slug;
  };

  const backfilled = await upsert({
    beginAt: new Date("2026-01-10T12:00:00Z"),
    name: "Lookup Playoffs",
    pandascoreId: 9711,
  });

  const backfilledEventSlug = await eventSlugOf(backfilled);

  const claimed = await upsert({
    beginAt: new Date("2026-01-10T12:00:00Z"),
    name: "Lookup Playoffs",
    pandascoreId: 9711,
    serie: { fullName: "Spring", pandascoreId: 9801, year: 2026 },
  });

  assert.equal(claimed.id, backfilled.id);
  assert.equal(
    await eventSlugOf(claimed),
    backfilledEventSlug,
    "a backfilled stage claims its own event for the serie instead of opening a duplicate",
  );
  const viewResult2 = await view(claimed.id);
  assert.equal(viewResult2.event.name, "Lookup League Spring");

  const unclaimed = await upsert({
    beginAt: new Date("2026-02-10T12:00:00Z"),
    name: "Group A",
    pandascoreId: 9712,
  });

  const unclaimedEventSlug = await eventSlugOf(unclaimed);

  const filed = await upsert({
    beginAt: new Date("2026-02-11T12:00:00Z"),
    name: "Group B",
    pandascoreId: 9713,
    serie: { fullName: "Group A", pandascoreId: 9802, year: 2026 },
  });

  assert.equal(
    await eventSlugOf(filed),
    unclaimedEventSlug,
    "a new stage is filed under the unclaimed event of its league with the same name",
  );

  const viewResult3 = await view(claimed.id);
  const leagueId = viewResult3.league.id;

  const response3 = await request(
    "POST",
    "/tournaments",
    { beginAt: "2026-04-01T12:00:00Z", leagueId, name: "Lookup League Group C" },
    staffCookie,
    201,
  );

  const manualEvent = response3.json(stageBody).tournament;

  assert.equal(manualEvent.event.name, "Lookup League Group C");

  const beside = await upsert({
    beginAt: new Date("2026-09-01T12:00:00Z"),
    name: "Group D",
    pandascoreId: 9714,
    serie: { fullName: "Group C", pandascoreId: 9803, year: 2026 },
  });

  const besideView = await view(beside.id);
  assert.notEqual(
    besideView.event.slug,
    manualEvent.event.slug,
    "a provider stage is never filed under a manual event",
  );
  assert.equal(besideView.event.name, "Lookup League Group C");
  const viewResult4 = await view(manualEvent.id);
  assert.equal(viewResult4.source, "manual");

  const response4 = await request(
    "POST",
    "/tournaments",
    {
      beginAt: "2026-03-01T00:00:00Z",
      endAt: "2026-03-02T00:00:00Z",
      leagueId,
      name: "Lookup League Counter Finals",
    },
    staffCookie,
    201,
  );

  const manualFinals = response4.json(stageBody).tournament;

  const counterpart = await upsert({
    beginAt: new Date("2026-03-01T12:00:00Z"),
    name: "Finals",
    pandascoreId: 9715,
    serie: { fullName: "Counter", pandascoreId: 9804, year: 2026 },
  });

  assert.equal(
    counterpart.id,
    manualFinals.id,
    "the single matching manual tournament becomes the synced stage",
  );
  const viewResult5 = await view(manualFinals.id);
  assert.equal(viewResult5.source, "pandascore");

  const ambiguous = [1, 2].map(() => ({
    beginAt: "2026-05-01T00:00:00Z",
    endAt: "2026-05-02T00:00:00Z",
    leagueId,
    name: "Lookup League Twin Finals",
  }));

  const twins: StageView[] = await mapSequentially(ambiguous, async (body) => {
    const response = await request("POST", "/tournaments", body, staffCookie, 201);

    return response.json(stageBody).tournament;
  });

  const twinFinals = {
    beginAt: new Date("2026-05-01T12:00:00Z"),
    league,
    name: "Finals",
    pandascoreId: 9716,
    serie: { fullName: "Twin", pandascoreId: 9805, year: 2026 },
  };

  const proposed = await mapSequentially(
    [1, 2],
    async () => await run(async () => await sync.upsertTournament(twinFinals)),
  );

  assert.deepEqual(
    proposed.map((outcome) => outcome.kind === "proposed" && outcome.link.created),
    [true, false],
    "several matching manual tournaments are proposed to staff once, never linked automatically",
  );
  assert.ok(
    proposed.every(
      (outcome) =>
        outcome.kind === "proposed" && twins.some((twin) => twin.id === outcome.link.tournamentId),
    ),
  );

  const execute = async (query: string) => await orm.em.fork().getConnection().execute(query);

  const proposals = z
    .array(z.object({ proposed_by_id: z.string().nullable(), status: z.string() }))
    .parse(
      await execute(
        `select "proposed_by_id", "status" from "roster_proposal"
        where "change"->>'kind' = 'link_pandascore' and "change"->>'pandascoreId' = '9716'`,
      ),
    );

  assert.deepEqual(proposals, [{ proposed_by_id: null, status: "pending" }]);
  assert.deepEqual(
    await execute(`select "id" from "tournament" where "pandascore_id" = 9716`),
    [],
    "nothing is imported while staff review the link",
  );

  const views = await Promise.all(twins.map(async (twin) => await view(twin.id)));

  for (const { source } of views) {
    assert.equal(source, "manual");
  }
};

export const verifyPandascoreAdoption = async ({
  app,
  orm,
  request,
  staffCookie,
  RequestContext,
}: CompetitionSyncContext) => {
  const { CompetitionSyncService } =
    await import("../../src/tournament/application/sync/competition-sync.service.ts");

  const { Player } = await import("../../src/roster/infrastructure/persistence/player.entity.ts");
  const { randomUUID } = await import("node:crypto");
  const sync = app.get(CompetitionSyncService);

  const run = <T,>(work: () => T) => RequestContext.create(orm.em.fork(), work);

  const importPlayer = async (pandascoreId: number, slug: string) => {
    await run(async () => {
      await sync.applyIncident({
        changeType: "creation",
        command: { currentTeam: null, player: { name: slug, pandascoreId, slug } },
        id: pandascoreId,
        kind: "player",
        modifiedAt: new Date(),
      });
    });
  };

  const imported = async (pandascoreId: number) =>
    await orm.em.fork().findOneOrFail(Player, { pandascoreId });

  const response5 = await request("POST", "/player", { name: "Adoption Legacy" }, staffCookie, 201);

  const legacy = response5.json(
    z.object({ player: z.looseObject({ id: z.string(), slug: z.string() }) }),
  ).player;

  await importPlayer(9951, legacy.slug);
  const importedResult = await imported(9951);
  assert.equal(
    importedResult.id,
    legacy.id,
    "a legacy row without a provider id is adopted through its slug",
  );

  const startgg = randomUUID();
  const em = orm.em.fork();
  em.persist(
    em.create(Player, {
      id: startgg,
      name: "Adoption Startgg",
      slug: "adoption-startgg",
      source: "startgg",
      status: "active",
    }),
  );
  await em.flush();
  await importPlayer(9952, "adoption-startgg");
  const created = await imported(9952);
  assert.notEqual(created.id, startgg, "a start.gg row is never adopted through its slug");
  assert.equal(created.slug, "adoption-startgg-9952");
  const findOneOrFailResult = await orm.em.fork().findOneOrFail(Player, { id: startgg });
  assert.equal(
    findOneOrFailResult.pandascoreId,
    null,
    "the start.gg row keeps its source and has no provider id",
  );
};

export const verifyRedistributableScope = async ({
  app,
  orm,
  request,
  staffCookie,
  RequestContext,
}: CompetitionSyncContext) => {
  const { MatchService } = await import("../../src/tournament/application/match/match.service.ts");

  const { TournamentPrizeService } =
    await import("../../src/tournament/application/tournament-prize.service.ts");

  const matches = app.get(MatchService);
  const prizes = app.get(TournamentPrizeService);

  const run = <T,>(work: () => T) => RequestContext.create(orm.em.fork(), work);

  const created = async <T,>(path: string, body: Payload, schema: z.ZodType<T>) => {
    const response6 = await request("POST", path, body, staffCookie, 201);

    return response6.json(schema);
  };

  const teamBody = z.object({ team: idRef });
  const response7 = await created("/team", { name: "Scope Alpha" }, teamBody);
  const alpha = response7.team.id;
  const response8 = await created("/team", { name: "Scope Beta" }, teamBody);
  const beta = response8.team.id;

  const finishedMatchOf = async (source: string) => {
    const { tournament } = await created(
      "/tournaments",
      {
        name: `Scope ${source} Cup`,
        source,
        teamIds: [alpha, beta],
      },
      z.object({
        tournament: z.looseObject({ id: z.string(), participants: z.array(idRef) }),
      }),
    );

    await created(
      `/tournaments/${tournament.id}/matches`,
      {
        beginAt: "2026-06-01T10:00:00Z",
        endAt: "2026-06-01T12:00:00Z",
        name: `Scope ${source} Final`,
        participantIds: tournament.participants.map(({ id }) => id),
        status: "finished",
      },
      z.looseObject({}),
    );

    const sourceUrl = "https://www.rocketleague.com/en/news/rlcs-official-rules";

    const response = await request(
      "PUT",
      `/tournaments/${tournament.id}/prizes`,
      { prizes: [{ amount: 1000, currency: "USD", placement: 1, sourceUrl, teamId: alpha }] },
      staffCookie,
    );

    assert.equal(
      response.json(z.object({ prizes: z.array(z.looseObject({ sourceUrl: z.string() })) }))
        .prizes[0]?.sourceUrl,
      sourceUrl,
      "a prize keeps the source staff entered",
    );

    return tournament.id;
  };

  const manualCup = await finishedMatchOf("manual");
  const startggCup = await finishedMatchOf("startgg");

  const finishedCups = async (options: { redistributableOnly: boolean }) => {
    const [rows, total] = await run(
      async () => await matches.list("results", { teamId: alpha, ...options }),
    );

    assert.equal(total, rows.length, "the total counts the rows that are returned");

    return rows.map((match) => match.tournament.id).toSorted(byText);
  };

  assert.deepEqual(
    await finishedCups({ redistributableOnly: false }),
    [manualCup, startggCup].toSorted(),
  );
  assert.deepEqual(
    await finishedCups({ redistributableOnly: true }),
    [manualCup],
    "redistributable lists never carry start.gg matches",
  );

  const earned = async (redistributableOnly: boolean) => {
    const runResult = await run(
      async () => await prizes.teamEarnings(alpha, { redistributableOnly }),
    );

    return runResult.totals;
  };

  assert.deepEqual(await earned(false), [{ amount: 2000, currency: "USD" }]);
  assert.deepEqual(
    await earned(true),
    [{ amount: 1000, currency: "USD" }],
    "redistributable earnings leave out start.gg tournaments",
  );

  await verifyCountries({ request, staffCookie });
};
