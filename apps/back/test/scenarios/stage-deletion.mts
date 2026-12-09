import assert from "node:assert/strict";
import { z } from "zod";
import { mapSequentially } from "../../src/common/application/sequentially.ts";
import type { Orm, Payload, Request } from "./support.mts";

const identified = z.looseObject({ id: z.string() });

const stageBody = z.object({
  tournament: z.looseObject({
    id: z.string(),
    participants: z.array(
      z.looseObject({ id: z.string(), team: z.looseObject({ id: z.string() }).nullable() }),
    ),
  }),
});

const summaryBody = z.object({
  excludedFromSync: z.boolean(),
  name: z.string(),
  summary: z.record(z.string(), z.number()),
});

const exclusionsBody = z.object({
  exclusions: z.array(
    z.looseObject({
      excludedBy: identified.nullable(),
      kind: z.string(),
      name: z.string(),
      pandascoreId: z.number(),
    }),
  ),
});

const countRow = z.array(z.object({ count: z.coerce.number() }));
const idRow = z.array(z.object({ id: z.string() }));

const PANDASCORE_STAGE_ID = 990_001;

const winnerOf = (previousMatchId: string) => ({ previousMatchId, type: "winner" });
const loserOf = (previousMatchId: string) => ({ previousMatchId, type: "loser" });
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

export interface StageDeletionContext {
  orm: Orm;
  request: Request;
  staffCookie: string;
  memberCookie: string;
}

export const verifyStageDeletion = async ({
  orm,
  request,
  staffCookie,
  memberCookie,
}: StageDeletionContext) => {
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

  const read = async <T,>(path: string, schema: z.ZodType<T>) => {
    const response = await request("GET", path, undefined, staffCookie, 200);

    return response.json(schema);
  };

  const { league } = await created(
    "/tournaments/leagues",
    { name: "Deletion League" },
    z.object({ league: identified }),
  );

  const { event } = await created(
    "/events",
    { leagueId: league.id, name: "Deletion Kick-Off" },
    z.object({ event: identified }),
  );

  const teams = await mapSequentially(
    ["Deletion Alpha", "Deletion Bravo", "Deletion Charlie", "Deletion Delta"],
    async (name) => {
      const { team } = await created("/team", { name }, z.object({ team: identified }));

      return team;
    },
  );

  const players = await mapSequentially(teams, async (team, index) => {
    const { player } = await created(
      "/player",
      { name: `Deletion Player ${index + 1}` },
      z.object({ player: identified }),
    );

    await request(
      "POST",
      `/player/${player.id}/contract`,
      { endDate: "2026-06-30", startDate: "2026-01-01", teamId: team.id },
      staffCookie,
      201,
    );

    return player;
  });

  const createStage = async (name: string, eventId: string) => {
    const { tournament } = await created(
      "/tournaments",
      { eventId, hasBracket: true, name, teamIds: ids(teams) },
      stageBody,
    );

    return tournament;
  };

  const playoffs = await createStage("Deletion Playoffs", event.id);
  const swiss = await createStage("Deletion Swiss", event.id);

  const seat = (stage: typeof playoffs, teamId: string) => {
    const participant = stage.participants.find(({ team }) => team?.id === teamId);

    assert.ok(participant, "every team entered the stage");

    return participant.id;
  };

  const [alpha, bravo, charlie, delta] = teams.map(({ id }) => seat(playoffs, id));

  const createMatch = async (stageId: string, body: Payload) => {
    const { match } = await created(
      `/tournaments/${stageId}/matches`,
      body,
      z.object({ match: identified }),
    );

    return match.id;
  };

  const upperSemi1 = await createMatch(playoffs.id, {
    name: "Upper Semifinal 1",
    participantIds: [alpha, bravo],
  });

  const upperSemi2 = await createMatch(playoffs.id, {
    name: "Upper Semifinal 2",
    participantIds: [charlie, delta],
  });

  const upperFinal = await createMatch(playoffs.id, {
    name: "Upper Final",
    participantIds: [],
    previousMatches: [winnerOf(upperSemi1), winnerOf(upperSemi2)],
  });

  const lowerRound = await createMatch(playoffs.id, {
    name: "Lower Round 1",
    participantIds: [],
    previousMatches: [loserOf(upperSemi1), loserOf(upperSemi2)],
  });

  const lowerFinal = await createMatch(playoffs.id, {
    name: "Lower Final",
    participantIds: [],
    previousMatches: [winnerOf(lowerRound), loserOf(upperFinal)],
  });

  const grandFinal = await createMatch(playoffs.id, {
    name: "Grand Final",
    participantIds: [],
    previousMatches: [winnerOf(upperFinal), winnerOf(lowerFinal)],
  });

  const playoffMatches = [upperSemi1, upperSemi2, upperFinal, lowerRound, lowerFinal, grandFinal];

  const swissMatch = await createMatch(swiss.id, {
    name: "Swiss Round 1",
    participantIds: teams.slice(0, 2).map(({ id }) => seat(swiss, id)),
  });

  const [staff] = idRow.parse(
    await execute(`select "id" from "user" where "email" = 'staff@example.test'`),
  );

  await execute(
    `insert into "match_result" ("id", "match_id", "participant_id", "score") values (?, ?, ?, 3), (?, ?, ?, 1)`,
    [`${upperSemi1}-a`, upperSemi1, alpha, `${upperSemi1}-b`, upperSemi1, bravo],
  );

  const [game] = idRow.parse(
    await execute(
      `insert into "match_game" ("match_id", "number", "blue_participant_id", "orange_participant_id")
      values (?, 1, ?, ?) returning "id"`,
      [upperSemi1, alpha, bravo],
    ),
  );

  const [replay] = idRow.parse(
    await execute(
      `insert into "match_game_replay" ("game_id", "ballchasing_id", "blue_goals", "orange_goals", "position")
      values (?, 'deletion-replay', 3, 1, 0) returning "id"`,
      [game.id],
    ),
  );

  await execute(
    `insert into "match_game_player" ("replay_id", "player_id", "name", "platform", "side", "goals", "assists", "saves", "shots", "demolitions")
    values (?, ?, 'Deletion Player 1', 'steam', 'blue', 2, 1, 3, 4, 0),
           (?, ?, 'Deletion Player 2', 'steam', 'orange', 1, 0, 2, 3, 1)`,
    [replay.id, players[0]?.id, replay.id, players[1]?.id],
  );
  await execute(
    `insert into "match_lineup_player" ("match_id", "participant_id", "player_id", "position")
    values (?, ?, ?, 0), (?, ?, ?, 0)`,
    [upperSemi1, alpha, players[0]?.id, upperSemi1, bravo, players[1]?.id],
  );
  await execute(
    `insert into "pickem_choice" ("id", "match_id", "picked_participant_id", "user_id", "created_at")
    values (?, ?, ?, ?, now())`,
    [`pick-${grandFinal}`, grandFinal, alpha, staff.id],
  );
  await execute(
    `insert into "reply" ("author_id", "content", "match_id", "created_at") values (?, 'Close series.', ?, now())`,
    [staff.id, upperSemi1],
  );
  await execute(
    `insert into "player_award" ("award_type", "participant_id", "player_id", "tournament_id") values ('mvp', ?, ?, ?)`,
    [alpha, players[0]?.id, playoffs.id],
  );
  await execute(
    `insert into "tournament_prize" ("tournament_id", "placement", "amount", "currency", "team_id") values (?, 1, 1000, 'EUR', ?)`,
    [playoffs.id, teams[0]?.id],
  );
  await execute(
    `insert into "match_stats_import" ("id", "event_id", "group_id", "status", "created_at")
    values (gen_random_uuid(), ?, 'deletion-group', 'finished', now())`,
    [event.id],
  );
  await execute(
    `update "match" set "streams" = '[{"url": "https://twitch.tv/rlesports"}]' where "id" = ?`,
    [grandFinal],
  );

  await request(
    "GET",
    `/tournaments/${playoffs.id}/deletion-summary`,
    undefined,
    memberCookie,
    403,
  );

  const stagePreview = await read(`/tournaments/${playoffs.id}/deletion-summary`, summaryBody);

  assert.deepEqual(stagePreview, {
    excludedFromSync: false,
    name: "Deletion Playoffs",
    summary: {
      awards: 1,
      comments: 1,
      events: 0,
      gameStats: 2,
      games: 1,
      lineups: 2,
      matches: 6,
      participants: 4,
      picks: 1,
      prizes: 1,
      replays: 1,
      stages: 1,
      statsImports: 0,
      streams: 1,
    },
  });

  await request("DELETE", `/tournaments/${playoffs.id}`, undefined, memberCookie, 403);
  await request("DELETE", `/tournaments/${playoffs.id}`, undefined, staffCookie, 204);
  await request("GET", `/tournaments/${playoffs.id}`, undefined, undefined, 404);

  const byMatch = [
    "match",
    "match_result",
    "bracket_link",
    "match_game",
    "match_lineup_player",
    "pickem_choice",
    "reply",
  ];

  assert.deepEqual(
    await Promise.all(
      byMatch.map(
        async (table) =>
          await count(`"${table}" where "${table === "match" ? "id" : "match_id"}" in (?)`, [
            playoffMatches,
          ]),
      ),
    ),
    byMatch.map(() => 0),
  );
  assert.equal(await count(`"bracket_link" where "previous_match_id" in (?)`, [playoffMatches]), 0);
  assert.equal(await count(`"match_game_replay" where "id" = ?`, [replay.id]), 0);
  assert.equal(await count(`"match_game_player" where "replay_id" = ?`, [replay.id]), 0);
  assert.deepEqual(
    await Promise.all(
      ["tournament_participant", "player_award", "tournament_prize"].map(
        async (table) => await count(`"${table}" where "tournament_id" = ?`, [playoffs.id]),
      ),
    ),
    [0, 0, 0],
  );
  assert.equal(
    await count(`"match_stats_import" where "event_id" = ?`, [event.id]),
    1,
    "stats imports belong to the event, which keeps a stage",
  );
  assert.equal(await count(`"match" where "id" = ?`, [swissMatch]), 1);

  const eventPreview = await read(`/events/${event.id}/deletion-summary`, summaryBody);

  assert.equal(eventPreview.summary.events, 1);
  assert.equal(eventPreview.summary.stages, 1);
  assert.equal(eventPreview.summary.matches, 1);
  assert.equal(eventPreview.summary.statsImports, 1);

  await request("DELETE", `/events/${event.id}`, undefined, memberCookie, 403);
  await request("DELETE", `/events/${event.id}`, undefined, staffCookie, 204);
  await request("GET", `/events/manual/${event.id}`, undefined, staffCookie, 404);
  await request("GET", `/tournaments/${swiss.id}`, undefined, undefined, 404);
  assert.equal(await count(`"match" where "id" = ?`, [swissMatch]), 0);
  assert.equal(await count(`"match_stats_import" where "event_id" = ?`, [event.id]), 0);

  assert.equal(await count(`"league" where "id" = ?`, [league.id]), 1);
  assert.equal(await count(`"team" where "id" in (?)`, [ids(teams)]), 4);
  assert.equal(await count(`"player" where "id" in (?)`, [ids(players)]), 4);
  assert.equal(await count(`"contract" where "player_id" in (?)`, [ids(players)]), 4);

  const { event: pandascoreEvent } = await created(
    "/events",
    { name: "Deletion PandaScore Open" },
    z.object({ event: identified }),
  );

  const pandascoreStage = await createStage("Deletion PandaScore Playoffs", pandascoreEvent.id);

  await execute(
    `update "tournament" set "source" = 'pandascore', "pandascore_id" = ? where "id" = ?`,
    [PANDASCORE_STAGE_ID, pandascoreStage.id],
  );

  const pandascorePreview = await read(
    `/tournaments/${pandascoreStage.id}/deletion-summary`,
    summaryBody,
  );

  assert.equal(pandascorePreview.excludedFromSync, true);
  assert.equal(pandascorePreview.summary.events, 1);

  await request("DELETE", `/tournaments/${pandascoreStage.id}`, undefined, staffCookie, 204);
  await request("GET", `/events/manual/${pandascoreEvent.id}`, undefined, staffCookie, 404);

  const findExclusion = async () => {
    const { exclusions } = await read("/pandascore-exclusions", exclusionsBody);

    return exclusions.find(({ pandascoreId }) => pandascoreId === PANDASCORE_STAGE_ID);
  };

  await request("GET", "/pandascore-exclusions", undefined, memberCookie, 403);

  const recorded = await findExclusion();

  assert.deepEqual(
    recorded && {
      excludedBy: recorded.excludedBy,
      kind: recorded.kind,
      name: recorded.name,
    },
    {
      excludedBy: { id: staff.id, name: "Integration Staff" },
      kind: "tournament",
      name: "Deletion PandaScore Playoffs",
    },
  );

  await request(
    "DELETE",
    `/pandascore-exclusions/league/${PANDASCORE_STAGE_ID}`,
    undefined,
    staffCookie,
    400,
  );
  await request(
    "DELETE",
    `/pandascore-exclusions/tournament/${PANDASCORE_STAGE_ID}`,
    undefined,
    memberCookie,
    403,
  );
  await request(
    "DELETE",
    `/pandascore-exclusions/tournament/${PANDASCORE_STAGE_ID}`,
    undefined,
    staffCookie,
    204,
  );
  await request(
    "DELETE",
    `/pandascore-exclusions/tournament/${PANDASCORE_STAGE_ID}`,
    undefined,
    staffCookie,
    404,
  );
  assert.equal(await findExclusion(), undefined);
};
