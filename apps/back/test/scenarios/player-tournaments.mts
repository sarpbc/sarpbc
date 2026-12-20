import assert from "node:assert/strict";
import { z } from "zod";
import { byJoined } from "./support.mts";
import type { Application, Orm, Request, RequestContextType } from "./support.mts";

export interface PlayerTournamentsContext {
  app: Application;
  orm: Orm;
  request: Request;
  staffCookie: string;
  memberCookie: string;
  RequestContext: RequestContextType;
}

const playerRef = z.object({ id: z.string(), name: z.string(), slug: z.string() });

const playerBody = z.object({ player: playerRef });

const soloTournamentBody = z.object({
  tournament: z.object({
    format: z.string(),
    id: z.string(),
    participants: z.array(
      z.object({ id: z.string(), players: z.array(playerRef), team: z.null() }),
    ),
  }),
});

const soloMatchBody = z.object({ match: z.object({ id: z.string(), slug: z.string() }) });

const tournamentDetailBody = z.object({
  tournament: z.object({
    format: z.string(),
    matches: z.array(
      z.object({
        participants: z.array(
          z.strictObject({ id: z.string(), players: z.array(playerRef), team: z.null() }),
        ),
        winnerId: z.string().nullable(),
      }),
    ),
  }),
});

const matchResultsBody = z.object({
  results: z.array(
    z.object({
      participants: z.array(
        z.object({ players: z.array(z.unknown()).optional(), team: z.unknown() }),
      ),
    }),
  ),
});

const playedTournamentsBody = z.object({ tournaments: z.array(z.object({ id: z.string() })) });

const gameBody = z.object({
  games: z.array(
    z.object({
      teams: z.array(
        z.object({
          participantId: z.string(),
          players: z.array(
            z.object({ player: z.object({ id: z.string() }), rating: z.number().nullable() }),
          ),
        }),
      ),
    }),
  ),
});

export const verifyPlayerTournaments = async ({
  app,
  orm,
  request,
  staffCookie,
  memberCookie,
  RequestContext,
}: PlayerTournamentsContext) => {
  const { MatchService } = await import("../../src/tournament/application/match/match.service.ts");

  const { RosterMergeService } =
    await import("../../src/roster/application/roster-merge.service.ts");

  const { ConflictError } = await import("../../src/common/domain/errors/conflict-error.ts");
  const { Team } = await import("../../src/roster/infrastructure/persistence/team.entity.ts");

  const { MikroOrmGameStatsStore } =
    await import("../../src/match-stats/infrastructure/persistence/match-stats.store.ts");

  const { MikroOrmStatsCandidates } =
    await import("../../src/match-stats/infrastructure/persistence/stats-candidates.store.ts");

  const { assignReplays } = await import("../../src/match-stats/domain/replay-matching.ts");

  const createPlayer = async (name: string) => {
    const response = await request("POST", "/player", { name }, staffCookie, 201);

    return response.json(playerBody).player;
  };

  const solo = await createPlayer("Fake Solo One");
  const rival = await createPlayer("Fake Solo Two");
  const teamsBefore = await orm.em.fork().count(Team, {});

  await request(
    "POST",
    "/tournaments",
    { format: "1v1", name: "Fake Knockout", playerParticipants: [[solo.id]] },
    memberCookie,
    403,
  );
  await request(
    "POST",
    "/tournaments",
    { format: "1v1", name: "Fake Knockout", playerParticipants: [[solo.id, rival.id]] },
    staffCookie,
    400,
  );

  const response2 = await request(
    "POST",
    "/tournaments",
    { format: "1v1", name: "Fake Knockout", playerParticipants: [[solo.id], [rival.id]] },
    staffCookie,
    201,
  );

  const { tournament } = response2.json(soloTournamentBody);

  assert.equal(tournament.format, "1v1");
  assert.ok(tournament.participants.every((participant) => participant.team === null));
  assert.deepEqual(
    tournament.participants
      .map((participant) => participant.players.map(({ id }) => id))
      .toSorted(byJoined),
    [[solo.id], [rival.id]].toSorted(byJoined),
  );
  assert.equal(await orm.em.fork().count(Team, {}), teamsBefore, "no team is created for players");

  const participantOf = (playerId: string) => {
    const participant = tournament.participants.find((entry) => entry.players[0].id === playerId);
    assert.ok(participant, "the tournament has the player");

    return participant.id;
  };

  const soloParticipant = participantOf(solo.id);
  const rivalParticipant = participantOf(rival.id);

  await request("PATCH", `/tournaments/${tournament.id}`, { format: "3v3" }, staffCookie, 400);

  const playedAt = new Date(Date.now() - 3_600_000);

  const response3 = await request(
    "POST",
    `/tournaments/${tournament.id}/matches`,
    {
      beginAt: playedAt.toISOString(),
      name: "Final",
      numberOfGames: 1,
      participantIds: [soloParticipant, rivalParticipant],
      status: "running",
    },
    staffCookie,
    201,
  );

  const { match } = response3.json(soloMatchBody);

  assert.equal(match.slug, "fake-solo-one-vs-fake-solo-two-fake-knockout");

  const scored = await RequestContext.create(
    orm.em.fork(),
    async () =>
      await app.get(MatchService).updateMatch(match.id, {
        results: [
          { participantId: soloParticipant, score: 1 },
          { participantId: rivalParticipant, score: 0 },
        ],
        status: "finished",
      }),
  );

  assert.ok(scored.winner, "the scored match has a winner");
  assert.equal(scored.winner.id, soloParticipant);

  const response4 = await request("GET", `/tournaments/${tournament.id}`);
  const detail = response4.json(tournamentDetailBody).tournament;

  assert.equal(detail.format, "1v1");
  assert.deepEqual(detail.matches[0].winnerId, soloParticipant);
  assert.deepEqual(
    detail.matches[0].participants.find((participant) => participant.id === soloParticipant),
    {
      id: soloParticipant,
      players: [{ id: solo.id, name: solo.name, slug: solo.slug }],
      team: null,
    },
  );

  const response5 = await request("GET", `/matches/results?tournamentId=${tournament.id}`);
  const results = response5.json(matchResultsBody);

  assert.equal(results.results[0].participants[0].team, null);
  assert.equal(results.results[0].participants[0].players?.length, 1);

  const response6 = await request("GET", `/player/${solo.id}/tournaments`);
  const played = response6.json(playedTournamentsBody).tournaments;

  assert.deepEqual(
    played.map(({ id }) => id),
    [tournament.id],
  );

  const [candidate] = await new MikroOrmStatsCandidates(orm.em.fork()).matches(tournament.id);
  assert.deepEqual(candidate.participants.map(({ teamNames }) => teamNames).toSorted(byJoined), [
    ["Fake Solo One"],
    ["Fake Solo Two"],
  ]);

  const [assignment] = assignReplays(
    [
      {
        blue: { goals: 0, name: null, playerNames: ["Fake Solo Two"] },
        id: "fake-1v1-replay",
        orange: { goals: 2, name: null, playerNames: ["Fake Solo One"] },
        playedAt,
        playedAtHasTimezone: true,
        rocketLeagueId: "RL-1v1",
        title: "Fake 1v1",
      },
    ],
    [candidate],
  );

  assert.equal(assignment.kind, "matched");
  assert.deepEqual(assignment.segments[0].sides, {
    blue: rivalParticipant,
    orange: soloParticipant,
  });

  const stat = {
    assists: 0,
    ballchasingStats: { core: { saves: 1, shots: 2 } },
    demolitions: 0,
    platform: "epic",
    saves: 1,
    secondsPlayed: 300,
    shots: 2,
  } as const;

  await new MikroOrmGameStatsStore(orm.em.fork()).save({
    blueParticipantId: rivalParticipant,
    learnedLinks: [],
    matchId: match.id,
    number: 1,
    orangeParticipantId: soloParticipant,
    replays: [
      {
        ballchasingId: "fake-1v1-replay",
        blueGoals: 0,
        orangeGoals: 2,
        playedAt,
        players: [
          {
            ...stat,
            goals: 0,
            name: "Fake Solo Two",
            platformId: "fake-two",
            playerId: rival.id,
            side: "blue",
          },
          {
            ...stat,
            goals: 2,
            name: "Fake Solo One",
            platformId: "fake-one",
            playerId: solo.id,
            side: "orange",
          },
        ],
        rocketLeagueId: "RL-1v1",
      },
    ],
  });
  const response7 = await request("GET", `/matches/${match.id}`);
  const [game] = response7.json(gameBody).games;
  assert.deepEqual(
    game.teams.map(({ participantId, players }) => [participantId, players[0].player.id]),
    [
      [rivalParticipant, rival.id],
      [soloParticipant, solo.id],
    ],
  );
  assert.deepEqual(
    game.teams.flatMap(({ players }) => players.map(({ rating }) => rating)),
    [null, null],
    "only 3v3 games are rated",
  );
  const attachment = await new MikroOrmGameStatsStore(orm.em.fork()).attachment("fake-1v1-replay");
  assert.ok(attachment, "the replay is attached");
  assert.deepEqual(attachment.teams, ["Fake Solo Two", "Fake Solo One"]);
  await assert.rejects(
    RequestContext.create(
      orm.em.fork(),
      async () => await app.get(RosterMergeService).mergePlayers(solo.id, rival.id),
    ),
    ConflictError,
    "two players of one 1v1 tournament cannot be merged into one participant",
  );
};
