import assert from "node:assert/strict";
import { z } from "zod";
import { importedStage } from "./support.mts";
import type { Application, Orm, Payload, Request, RequestContextType } from "./support.mts";

const identified = z.looseObject({ id: z.string() });

const stageBody = z.object({
  tournament: z.looseObject({
    id: z.string(),
    participants: z.array(
      z.looseObject({ id: z.string(), team: z.looseObject({ id: z.string() }).nullable() }),
    ),
  }),
});

const eventBody = z.object({ event: z.looseObject({ id: z.string(), slug: z.string() }) });

const countRow = z.array(z.object({ count: z.coerce.number() }));

const matchRows = z.array(
  z.object({
    begin_at: z.union([z.date(), z.string()]).nullable(),
    id: z.string(),
    name: z.string(),
    pandascore_id: z.number().nullable(),
  }),
);

const sideRows = z.array(z.object({ team_id: z.string() }));
const scoreRows = z.array(z.object({ score: z.number(), team_id: z.string() }));
const linkRows = z.array(z.object({ previous_match_id: z.string(), type: z.string() }));

const stageRows = z.array(
  z.object({ event_id: z.string(), pandascore_id: z.number().nullable(), source: z.string() }),
);

const teamRows = z.array(z.object({ id: z.string(), pandascore_id: z.number() }));

const STAGE_ID = 9_870_001;
const SERIE_ID = 9_870_101;

const teams = [
  { name: "Link Alpha", pandascoreId: 9_870_201, slug: "link-alpha" },
  { name: "Link Bravo", pandascoreId: 9_870_202, slug: "link-bravo" },
  { name: "Link Charlie", pandascoreId: 9_870_203, slug: "link-charlie" },
  { name: "Link Delta", pandascoreId: 9_870_204, slug: "link-delta" },
] as const;

const [alpha, bravo, charlie, delta] = teams;

const day = (date: number, hour: number) => new Date(Date.UTC(2027, 0, date, hour));

export interface PandascoreLinkContext {
  app: Application;
  orm: Orm;
  request: Request;
  staffCookie: string;
  RequestContext: RequestContextType;
}

/**
 * Reproduces the Kick-Off duplicate: the sync imported a manual double elimination stage again
 * under a `-2` event; staff link the PandaScore id to the manual stage.
 */
export const verifyPandascoreLink = async ({
  app,
  orm,
  request,
  staffCookie,
  RequestContext,
}: PandascoreLinkContext) => {
  const { CompetitionSyncService } =
    await import("../../src/tournament/application/sync/competition-sync.service.ts");

  const sync = app.get(CompetitionSyncService);
  const run = <T,>(work: () => T) => RequestContext.create(orm.em.fork(), work);

  const execute = async (query: string, params: unknown[] = []) =>
    await orm.em.fork().getConnection().execute(query, params);

  const count = async (query: string, params: unknown[]) => {
    const [row] = countRow.parse(await execute(`select count(*) from ${query}`, params));

    return row.count;
  };

  const created = async <T,>(path: string, body: Payload, schema: z.ZodType<T>) => {
    const response = await request("POST", path, body, staffCookie, 201);

    return response.json(schema);
  };

  const { league } = await created(
    "/tournaments/leagues",
    { name: "Link Manual League" },
    z.object({ league: identified }),
  );

  const { event: manualEvent } = await created(
    "/events",
    { leagueId: league.id, name: "Link League Kick-Off 2027" },
    eventBody,
  );

  const command = {
    beginAt: day(15, 12),
    endAt: day(17, 22),
    expectedRoster: teams.map((team) => ({ players: [], team })),
    hasBracket: true,
    league: { name: "Link League", pandascoreId: 9_870_301, slug: "link-league" },
    name: "Playoffs",
    pandascoreId: STAGE_ID,
    serie: { fullName: "Kick-Off 2027", pandascoreId: SERIE_ID, year: 2027 },
  };

  const providerMatch = (
    pandascoreId: number,
    name: string,
    sides: readonly (typeof teams)[number][],
    beginAt: Date,
    scores: readonly number[],
  ) => ({
    beginAt,
    endAt: scores.length > 0 ? new Date(beginAt.getTime() + 3_600_000) : undefined,
    forfeit: false,
    name,
    numberOfGames: 7,
    officialStreams: [],
    opponentPandascoreIds: sides.map(({ pandascoreId: id }) => id),
    opponentSlugs: sides.map(({ slug }) => slug),
    pandascoreId,
    previousMatches: [],
    results: scores.map((score, index) => ({
      score,
      teamPandascoreId: sides[index]?.pandascoreId ?? 0,
    })),
    slug: `link-${pandascoreId}`,
    status: scores.length > 0 ? "finished" : "not_started",
    tournamentPandascoreId: STAGE_ID,
    winnerPandascoreTeamId: null,
  });

  const matches = [
    providerMatch(
      9_870_401,
      "Upper bracket semifinal 1: Alpha vs Bravo",
      [alpha, bravo],
      day(15, 14),
      [4, 1],
    ),
    providerMatch(
      9_870_402,
      "Upper bracket semifinal 2: Charlie vs Delta",
      [charlie, delta],
      day(15, 17),
      [4, 3],
    ),
    providerMatch(
      9_870_403,
      "Lower bracket final: Bravo vs Delta",
      [bravo, delta],
      day(16, 15),
      [2, 4],
    ),
    providerMatch(9_870_404, "Grand final: Alpha vs Charlie", [alpha, charlie], day(17, 18), []),
  ];

  const duplicate = await run(async () =>
    importedStage(await sync.upsertTournament(command, matches)),
  );

  const [duplicateStage] = stageRows.parse(
    await execute(`select "event_id", "pandascore_id", "source" from "tournament" where "id" = ?`, [
      duplicate.id,
    ]),
  );

  const [duplicateEvent] = z
    .array(z.object({ slug: z.string() }))
    .parse(
      await execute(`select "slug" from "tournament_event" where "id" = ?`, [
        duplicateStage.event_id,
      ]),
    );

  assert.equal(
    duplicateEvent.slug,
    `${manualEvent.slug}-2`,
    "the sync duplicated the manual event",
  );

  const teamIds = new Map(
    teamRows
      .parse(
        await execute(`select "id", "pandascore_id" from "team" where "pandascore_id" in (?)`, [
          teams.map(({ pandascoreId }) => pandascoreId),
        ]),
      )
      .map(({ id, pandascore_id }) => [pandascore_id, id]),
  );

  const teamId = (team: (typeof teams)[number]) => {
    const id = teamIds.get(team.pandascoreId);
    assert.ok(id !== undefined, `${team.name} was imported`);

    return id;
  };

  const { tournament: manual } = await created(
    "/tournaments",
    {
      beginAt: day(15, 0).toISOString(),
      endAt: day(17, 0).toISOString(),
      eventId: manualEvent.id,
      hasBracket: true,
      name: "Playoffs",
      teamIds: teams.map(teamId),
    },
    stageBody,
  );

  const seat = (team: (typeof teams)[number]) => {
    const participant = manual.participants.find((entry) => entry.team?.id === teamId(team));
    assert.ok(participant, `${team.name} entered the manual stage`);

    return participant.id;
  };

  const createMatch = async (body: Payload) => {
    const { match } = await created(
      `/tournaments/${manual.id}/matches`,
      body,
      z.object({ match: identified }),
    );

    return match.id;
  };

  const semifinal1 = await createMatch({
    beginAt: day(15, 13).toISOString(),
    name: "Upper Bracket Semifinal 1",
    participantIds: [seat(bravo), seat(alpha)],
  });

  const semifinal2 = await createMatch({
    beginAt: day(15, 16).toISOString(),
    name: "Upper Bracket Semifinal 2",
    participantIds: [seat(delta), seat(charlie)],
  });

  const grandFinal = await createMatch({
    beginAt: day(17, 17).toISOString(),
    name: "Grand Final",
    participantIds: [seat(charlie), seat(alpha)],
    previousMatches: [
      { previousMatchId: semifinal1, type: "winner" },
      { previousMatchId: semifinal2, type: "winner" },
    ],
  });

  const [staff] = z
    .array(identified)
    .parse(await execute(`select "id" from "user" where "email" = 'staff@example.test'`));

  const duplicateMatchId = async (pandascoreId: number) => {
    const [row] = matchRows.parse(
      await execute(
        `select "id", "pandascore_id", "name", "begin_at" from "match" where "pandascore_id" = ?`,
        [pandascoreId],
      ),
    );

    return row.id;
  };

  await execute(
    `insert into "reply" ("author_id", "content", "match_id", "created_at") values (?, 'Linked series.', ?, now())`,
    [staff.id, await duplicateMatchId(9_870_401)],
  );

  const linked = await run(async () => await sync.upsertTournament(command, matches, manual.id));

  assert.equal(linked.kind, "imported");
  assert.equal(linked.kind === "imported" && linked.tournament.id, manual.id);
  assert.deepEqual(linked.kind === "imported" && linked.merged, {
    attachments: {
      comments: 1,
      games: 0,
      lineups: 0,
      picks: 0,
      streams: 0,
      viewership: 0,
      vods: 0,
    },
    eventId: duplicateStage.event_id,
    movedMatches: 1,
    pairedMatches: 3,
    removedEvent: true,
    stageId: duplicate.id,
  });

  const [stage] = stageRows.parse(
    await execute(`select "event_id", "pandascore_id", "source" from "tournament" where "id" = ?`, [
      manual.id,
    ]),
  );

  assert.deepEqual(stage, {
    event_id: manualEvent.id,
    pandascore_id: STAGE_ID,
    source: "pandascore",
  });
  assert.equal(await count(`"tournament" where "id" = ?`, [duplicate.id]), 0);
  assert.equal(await count(`"tournament_event" where "id" = ?`, [duplicateStage.event_id]), 0);
  assert.equal(await count(`"tournament_event" where "slug" = ?`, [duplicateEvent.slug]), 0);
  assert.equal(await count(`"pandascore_exclusion" where "pandascore_id" = ?`, [STAGE_ID]), 0);

  const stageMatches = matchRows.parse(
    await execute(
      `select "id", "pandascore_id", "name", "begin_at" from "match" where "tournament_id" = ? order by "begin_at"`,
      [manual.id],
    ),
  );

  assert.deepEqual(
    stageMatches.map(({ id, name, pandascore_id }) => ({ id, name, pandascoreId: pandascore_id })),
    [
      { id: semifinal1, name: "Upper Bracket Semifinal 1", pandascoreId: 9_870_401 },
      { id: semifinal2, name: "Upper Bracket Semifinal 2", pandascoreId: 9_870_402 },
      {
        id: stageMatches[2]?.id,
        name: "Lower bracket final: Bravo vs Delta",
        pandascoreId: 9_870_403,
      },
      { id: grandFinal, name: "Grand Final", pandascoreId: 9_870_404 },
    ],
  );
  assert.equal(
    await count(`"match" where "pandascore_id" between ? and ?`, [9_870_401, 9_870_404]),
    4,
  );
  assert.deepEqual(
    stageMatches.map(({ begin_at }) =>
      begin_at === null ? null : new Date(begin_at).toISOString(),
    ),
    matches.map(({ beginAt }) => beginAt.toISOString()),
    "PandaScore times replace the manual ones",
  );

  const sides = async (matchId: string) =>
    sideRows
      .parse(
        await execute(
          `select "p"."team_id" from "match_participants" "mp"
          join "tournament_participant" "p" on "p"."id" = "mp"."tournament_participant_id"
          where "mp"."match_id" = ? order by "mp"."id"`,
          [matchId],
        ),
      )
      .map(({ team_id }) => team_id);

  assert.deepEqual(
    await sides(semifinal1),
    [teamId(bravo), teamId(alpha)],
    "the site's side order stays",
  );
  assert.deepEqual(await sides(grandFinal), [teamId(charlie), teamId(alpha)]);
  assert.deepEqual(await sides(stageMatches[2]?.id ?? ""), [teamId(bravo), teamId(delta)]);
  assert.equal(
    await count(
      `"match_participants" "mp" join "tournament_participant" "p" on "p"."id" = "mp"."tournament_participant_id"
      where "mp"."match_id" = ? and "p"."tournament_id" <> ?`,
      [stageMatches[2]?.id, manual.id],
    ),
    0,
    "the moved match plays with the manual stage's participants",
  );

  const scores = scoreRows.parse(
    await execute(
      `select "r"."score", "p"."team_id" from "match_result" "r"
      join "tournament_participant" "p" on "p"."id" = "r"."participant_id"
      where "r"."match_id" = ? order by "r"."score" desc`,
      [semifinal1],
    ),
  );

  assert.deepEqual(scores, [
    { score: 4, team_id: teamId(alpha) },
    { score: 1, team_id: teamId(bravo) },
  ]);
  assert.deepEqual(
    linkRows.parse(
      await execute(
        `select "previous_match_id", "type" from "bracket_link" where "match_id" = ? order by "previous_match_id" = ? desc`,
        [grandFinal, semifinal1],
      ),
    ),
    [
      { previous_match_id: semifinal1, type: "winner" },
      { previous_match_id: semifinal2, type: "winner" },
    ],
    "the site's bracket links stay",
  );
  assert.equal(await count(`"reply" where "match_id" = ?`, [semifinal1]), 1);
  assert.equal(await count(`"team" where "id" in (?)`, [teams.map(teamId)]), 4);
  assert.equal(await count(`"tournament_participant" where "tournament_id" = ?`, [manual.id]), 4);
};
