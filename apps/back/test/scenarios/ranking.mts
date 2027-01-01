import assert from "node:assert/strict";
import { z } from "zod";
import { mapSequentially } from "../../src/common/application/sequentially.ts";
import type { Orm, Payload, Request } from "./support.mts";

export interface RankingContext {
  memberCookie: string;
  orm: Orm;
  request: Request;
  staffCookie: string;
}

const named = z.object({ id: z.string(), name: z.string() });

const stageRef = z.object({
  event: z.object({ id: z.string() }),
  id: z.string(),
  participants: z.array(z.object({ id: z.string(), team: named })),
});

const category = z.object({ id: z.string(), name: z.string(), points: z.number() });

const ranking = z.object({
  entries: z.array(
    z.object({
      players: z.array(z.object({ name: z.string() })),
      points: z.number(),
      rank: z.number(),
      results: z.array(z.object({ place: z.number(), points: z.number(), teamName: z.string() })),
      team: z.object({ name: z.string() }),
    }),
  ),
});

const rankingEvents = z.object({
  events: z.array(
    z.object({
      categoryId: z.string().nullable(),
      id: z.string(),
      missingRosters: z.array(z.string()),
    }),
  ),
});

const settingsBody = z.object({
  settings: z.object({
    expiryMonths: z.number(),
    firstShare: z.number(),
    fullMonths: z.number(),
    partialRosterShare: z.number(),
    secondShare: z.number(),
    topEightShare: z.number(),
    topFourShare: z.number(),
    topSixteenShare: z.number(),
  }),
});

const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

export const verifyRanking = async ({
  memberCookie,
  orm,
  request,
  staffCookie,
}: RankingContext) => {
  const created = async <T,>(schema: z.ZodType<T>, path: string, body: Payload) => {
    const response = await request("POST", path, body, staffCookie, 201);

    return response.json(schema);
  };

  const sql = async (query: string, params: (string | number)[]) =>
    await orm.em.fork().getConnection().execute(query, params);

  const team = async (name: string) => {
    const body = await created(z.object({ team: named }), "/team", { name });

    return body.team;
  };

  const player = async (name: string) => {
    const body = await created(z.object({ player: named }), "/player", { name });

    return body.player;
  };

  const signed = async (playerId: string, teamId: string) => {
    await sql(
      `insert into "contract" ("player_id", "team_id", "role", "start_date") values (?, ?, 'active', current_date - 5)`,
      [playerId, teamId],
    );
  };

  const winners = await team("Ranking Winners");
  const heirs = await team("Ranking Heirs");
  const strangers = await team("Ranking Strangers");
  const trio = await mapSequentially(["Rank One", "Rank Two", "Rank Three"], player);

  const { tournament } = await created(z.object({ tournament: stageRef }), "/tournaments", {
    name: "Ranking Major",
    teamIds: [winners.id, strangers.id],
  });

  await sql(
    `update "tournament" set "format" = '3v3', "begin_at" = ?, "end_at" = ? where "id" = ?`,
    [daysAgo(11), daysAgo(10), tournament.id],
  );

  const sideOf = (teamId: string) => {
    const side = tournament.participants.find((participant) => participant.team.id === teamId);
    assert.ok(side, "the stage has the team");

    return side.id;
  };

  const matchId = crypto.randomUUID();
  await sql(
    `insert into "match" ("id", "name", "status", "begin_at", "source", "tournament_id", "winner_id", "created_at", "updated_at") values (?, 'Final', 'finished', ?, 'manual', ?, ?, now(), now())`,
    [matchId, daysAgo(10), tournament.id, sideOf(winners.id)],
  );
  await mapSequentially([winners.id, strangers.id], async (teamId) => {
    await sql(
      `insert into "match_participants" ("match_id", "tournament_participant_id") values (?, ?)`,
      [matchId, sideOf(teamId)],
    );
  });
  await mapSequentially(trio, async ({ id }) => {
    await sql(
      `insert into "tournament_participant_players" ("tournament_participant_id", "player_id") values (?, ?)`,
      [sideOf(winners.id), id],
    );
    await signed(id, heirs.id);
  });

  const ranked = async (query = "") => {
    const response = await request("GET", `/ranking${query}`);
    const { entries } = response.json(ranking);

    return entries.find((entry) => entry.team.name === heirs.name);
  };

  const eventOf = async () => {
    const response = await request("GET", "/ranking-weights/events", undefined, staffCookie);

    return response.json(rankingEvents).events.find(({ id }) => id === tournament.event.id);
  };

  const pointsOf = async () => {
    const entry = await ranked();

    return entry?.points;
  };

  const categoryOf = async () => {
    const event = await eventOf();

    return event?.categoryId;
  };

  await request("GET", "/ranking-weights/events", undefined, memberCookie, 403);
  assert.equal(await categoryOf(), null, "a new event is listed without a category");
  assert.equal(await ranked(), undefined, "an unclassified event gives no points");

  const { category: major } = await created(z.object({ category }), "/ranking-weights/categories", {
    name: "Ranking Test Major",
    points: 700,
  });

  await request(
    "POST",
    "/ranking-weights/categories",
    { name: major.name, points: 1 },
    staffCookie,
    409,
  );

  const classify = async (categoryId: string | null) => {
    await request(
      "PUT",
      `/ranking-weights/events/${tournament.event.id}`,
      { categoryId },
      staffCookie,
      204,
    );
  };

  await classify(major.id);
  await classify(major.id);

  assert.deepEqual(
    await eventOf(),
    { categoryId: major.id, id: tournament.event.id, missingRosters: [strangers.name] },
    "staff see the team whose roster is unknown",
  );

  const entry = await ranked();
  assert.equal(entry?.points, 700, "the result follows the trio to its new team");
  assert.deepEqual(entry.results, [{ place: 1, points: 700, teamName: winners.name }]);
  assert.equal(entry.players.length, 3);

  const { tournament: regional } = await created(
    z.object({ tournament: stageRef }),
    "/tournaments",
    { name: "Ranking Regional", teamIds: [heirs.id] },
  );

  const leagueId = crypto.randomUUID();
  await sql(
    `insert into "league" ("id", "name", "slug", "created_at", "updated_at") values (?, 'Ranking RLCS NA', 'rl-na-rlcs', now(), now())`,
    [leagueId],
  );
  await sql(`update "tournament" set "league_id" = ?, "begin_at" = ? where "id" = ?`, [
    leagueId,
    daysAgo(3),
    regional.id,
  ]);

  const regionalEntry = await ranked("?region=na");
  assert.equal(regionalEntry?.rank, 1, "a region ranks the teams last seen in its league");
  assert.equal(await ranked("?region=eu"), undefined, "another region leaves the team out");
  await request("GET", "/ranking?region=moon", undefined, undefined, 400);

  await request(
    "PATCH",
    `/ranking-weights/categories/${major.id}`,
    { name: major.name, points: 500 },
    staffCookie,
  );
  assert.equal(await pointsOf(), 500, "a new category weight applies at once");

  const settingsResponse = await request(
    "GET",
    "/ranking-weights/settings",
    undefined,
    staffCookie,
  );

  const { settings } = settingsResponse.json(settingsBody);

  await request("PUT", "/ranking-weights/settings", { ...settings, firstShare: 50 }, staffCookie);
  assert.equal(await pointsOf(), 250, "a new share applies at once");
  await request(
    "PUT",
    "/ranking-weights/settings",
    { ...settings, expiryMonths: 3 },
    staffCookie,
    400,
  );
  await request("PUT", "/ranking-weights/settings", settings, staffCookie);

  await sql(`update "contract" set "end_date" = current_date where "player_id" = ?`, [trio[0].id]);
  assert.equal(await pointsOf(), 335, "a team that keeps two players keeps the partial share");

  await request("DELETE", `/ranking-weights/categories/${major.id}`, undefined, staffCookie, 204);
  assert.equal(await categoryOf(), null, "deleting a category frees its events");
};
