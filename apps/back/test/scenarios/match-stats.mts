import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { StatsPlayerLinkInput } from "@sarpbc/types";
import { z } from "zod";
import type {
  GamePlayerRecord,
  GameRecord,
  GameReplayRecord,
  PlayerLink,
} from "../../src/match-stats/application/ports.ts";
import { mapSequentially } from "../../src/common/application/sequentially.ts";
import { emptyRatingInputs, rating } from "../../src/match-stats/domain/rating.ts";
import type { Side } from "../../src/match-stats/domain/replay-matching.ts";
import type { Application, Orm, Request } from "./support.mts";
import { verifyReplayAnalysis } from "./replay-analysis.mts";

interface MatchStatsContext {
  app: Application;
  orm: Orm;
  request: Request;
  staffCookie: string;
  memberCookie: string;
  competition: {
    tournamentId: string;
    participantId: string;
    rivalParticipantId: string;
    playerId: string;
    matchId: string;
  };
}

const identified = z.looseObject({ id: z.string() });

const errorBody = z.looseObject({ code: z.string() });

const replayIds = z.array(z.looseObject({ ballchasingId: z.string() }));

const deletedGame = z.looseObject({ number: z.number(), replays: replayIds });

const statsImports = z.object({
  groupId: z.string().nullable(),
  imports: z.array(
    z.looseObject({ error: z.string().nullable(), processed: z.number(), status: z.string() }),
  ),
});

const matchGames = z.object({
  games: z.array(
    z.looseObject({
      ballchasingIds: z.array(z.string()),
      number: z.number(),
      teams: z.array(
        z.looseObject({
          goals: z.number(),
          participantId: z.string(),
          players: z.array(z.looseObject({ name: z.string(), player: identified.nullable() })),
        }),
      ),
    }),
  ),
});

const statCount = z.number();

const playerStats = z.looseObject({
  games: z.number(),
  players: z.array(
    z.looseObject({
      games: z.number(),
      goalParticipation: z.number(),
      player: identified,
      rating: z.number().nullable(),
      teams: z.array(z.looseObject({ name: z.string() })).min(1),
      totals: z.looseObject({
        assists: statCount,
        demolitions: statCount,
        goals: statCount,
        saves: statCount,
        shots: statCount,
      }),
    }),
  ),
  unlinkedAccounts: z.number(),
});

const stageTotals = z.looseObject({
  games: z.number(),
  players: z.array(
    z.looseObject({
      games: z.number(),
      player: identified,
      totals: z.looseObject({ goals: statCount }),
    }),
  ),
});

const playerCareer = z.object({
  career: z.looseObject({ games: z.number() }),
  events: z.array(
    z.looseObject({
      event: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
      games: z.number(),
      lastPlayedAt: z.string().nullable(),
    }),
  ),
});

const tournamentBody = z.object({
  tournament: z.looseObject({
    event: z.looseObject({ id: z.string(), name: z.string(), slug: z.string() }),
    name: z.string(),
    participants: z.array(
      z.looseObject({ id: z.string(), team: z.looseObject({ name: z.string() }).nullish() }),
    ),
  }),
});

const statsPlayerAccounts = z.looseObject({
  players: z.array(
    z.looseObject({
      games: z.number(),
      name: z.string(),
      platform: z.string(),
      platformId: z.string(),
      player: identified.nullable(),
      team: z.looseObject({ name: z.string(), participantId: z.string() }),
    }),
  ),
  rosters: z.array(z.looseObject({ participantId: z.string(), players: z.array(identified) })),
});

const linkResult = z.looseObject({
  link: z.looseObject({ platform: z.string(), platformId: z.string(), playerId: z.string() }),
  linkedRows: z.number(),
});

const storedGames = z.object({
  games: z.array(z.looseObject({ matchId: z.string(), number: z.number(), replays: replayIds })),
});

const statKeys = ["goals", "assists", "saves", "shots", "demolitions"] as const;

export const verifyMatchStats = async ({
  app,
  orm,
  request,
  staffCookie,
  memberCookie,
  competition,
}: MatchStatsContext) => {
  const { RequestContext } = await import("@mikro-orm/core");

  const { MikroOrmGameStatsStore } =
    await import("../../src/match-stats/infrastructure/persistence/match-stats.store.ts");

  const { MikroOrmStatsCandidates } =
    await import("../../src/match-stats/infrastructure/persistence/stats-candidates.store.ts");

  const { MikroOrmEventStatsGroups } =
    await import("../../src/match-stats/infrastructure/persistence/event-stats-groups.store.ts");

  const { MikroOrmStatsImportStore } =
    await import("../../src/match-stats/infrastructure/persistence/stats-import.store.ts");

  const { MatchGamePlayer } =
    await import("../../src/match-stats/infrastructure/persistence/match-game-player.entity.ts");

  const { PlayerPlatformLink } =
    await import("../../src/match-stats/infrastructure/persistence/player-platform-link.entity.ts");

  const { TournamentParticipant } =
    await import("../../src/tournament/infrastructure/competition-persistence.ts");

  const { RosterMergeService } =
    await import("../../src/roster/application/roster-merge.service.ts");

  const { Player } = await import("../../src/roster/infrastructure/persistence/player.entity.ts");
  const { tournamentId, participantId, rivalParticipantId, playerId, matchId } = competition;

  const [{ event_id: eventId }] = z
    .tuple([z.object({ event_id: z.string() })])
    .parse(
      await orm.em
        .fork()
        .getConnection()
        .execute("select event_id from tournament where id = ?", [tournamentId]),
    );

  const importsUrl = `/events/${eventId}/stats-imports`;
  const groupUrl = `/events/${eventId}/stats-group`;

  await request("PUT", groupUrl, { group: "pilot-group" }, memberCookie, 403);

  const response = await request("PUT", groupUrl, { group: "pilot-group" }, staffCookie, 500);
  const unconfigured = response.json(errorBody);

  assert.equal(unconfigured.code, "ballchasing_not_configured");
  await request("POST", importsUrl, undefined, staffCookie, 500);
  const cleared = await request("PUT", groupUrl, { group: null }, staffCookie);
  assert.deepEqual(cleared.json(statsImports), { groupId: null, imports: [] });
  const response2 = await request("GET", importsUrl, undefined, staffCookie);
  assert.deepEqual(response2.json(statsImports), { groupId: null, imports: [] });

  const groups = () => new MikroOrmEventStatsGroups(orm.em.fork());
  await groups().setGroup(eventId, "pilot-group");
  await groups().setGroup(eventId, "pilot-group-2");
  assert.equal(await groups().group(eventId), "pilot-group-2");
  assert.deepEqual(await groups().awaitingStats(new Date(0)), [
    { eventId, groupId: "pilot-group-2" },
  ]);
  assert.deepEqual(await groups().awaitingStats(new Date(0), matchId), [
    { eventId, groupId: "pilot-group-2" },
  ]);
  assert.deepEqual(await groups().awaitingStats(new Date(0), randomUUID()), []);
  assert.deepEqual(await groups().awaitingStats(new Date(Date.now() + 86_400_000)), []);

  const ballchasingStats = {
    boost: { count_stolen_small: 20 },
    core: { goals: 1, saves: 2, shots: 3 },
    demo: { inflicted: 1, taken: 1 },
    positioning: { time_behind_ball: 200, time_offensive_third: 60 },
  };

  const stat = {
    assists: 0,
    ballchasingStats,
    demolitions: 1,
    goals: 1,
    platform: "epic",
    saves: 2,
    secondsPlayed: 300,
    shots: 3,
  };

  const record = ({
    ballchasingId,
    learnedLinks = [],
    number,
    players,
  }: Pick<GameRecord, "number"> &
    Pick<GameReplayRecord, "ballchasingId" | "players"> &
    Partial<Pick<GameRecord, "learnedLinks">>) =>
    ({
      blueParticipantId: participantId,
      learnedLinks,
      matchId,
      number,
      orangeParticipantId: rivalParticipantId,
      replays: [
        {
          ballchasingId,
          blueGoals: 1,
          orangeGoals: 0,
          playedAt: new Date(),
          players,
          rocketLeagueId: `RL-${ballchasingId}`,
        },
      ],
    }) satisfies GameRecord;

  const firstPlayers: GamePlayerRecord[] = [
    { ...stat, name: "KC Veteran", platformId: "a", playerId, side: "blue" },
    { ...stat, goals: 0, name: "Stand-in", platformId: null, playerId: null, side: "orange" },
  ];

  const game = record({ ballchasingId: "integration-replay-1", number: 1, players: firstPlayers });

  await new MikroOrmGameStatsStore(orm.em.fork()).save(game);
  await verifyReplayAnalysis({
    ballchasingId: "integration-replay-1",
    eventId,
    matchId,
    memberCookie,
    orm,
    playerId,
    request,
    staffCookie,
    tournamentId,
  });
  assert.deepEqual(
    await groups().awaitingStats(new Date(0)),
    [],
    "a match with stats awaits nothing",
  );
  await assert.rejects(
    new MikroOrmGameStatsStore(orm.em.fork()).save({ ...game, number: 2 }),
    "the Ballchasing replay id is unique",
  );
  await assert.rejects(
    new MikroOrmGameStatsStore(orm.em.fork()).save(
      record({ ballchasingId: "integration-replay-other", number: 1, players: firstPlayers }),
    ),
    "a match holds one game per number",
  );
  assert.equal(
    await orm.em.fork().count(MatchGamePlayer, {}),
    2,
    "a rejected game leaves no player rows",
  );

  const ratingStore = () => new MikroOrmGameStatsStore(orm.em.fork());

  assert.deepEqual(
    [...(await ratingStore().withoutRatingInputs(["integration-replay-1"]))],
    [],
    "imported rows carry the rating inputs",
  );
  await orm.em
    .fork()
    .getConnection()
    .execute("update match_game_player set ballchasing_stats = null");
  assert.deepEqual(
    [...(await ratingStore().withoutRatingInputs(["integration-replay-1", "other"]))],
    ["integration-replay-1"],
    "a replay imported before its Ballchasing stats were kept lacks the rating inputs",
  );
  await ratingStore().fillRatingInputs(
    "integration-replay-1",
    firstPlayers.map((player) => ({ ...player, secondsPlayed: 305 })),
  );

  const filled = await orm.em.fork().find(MatchGamePlayer, {}, { orderBy: { name: "ASC" } });

  assert.deepEqual(
    filled.map((row) => [row.name, row.secondsPlayed, row.ballchasingStats]),
    [
      ["KC Veteran", 305, ballchasingStats],
      ["Stand-in", 305, ballchasingStats],
    ],
    "filling matches rows by account, else by name",
  );
  assert.deepEqual(
    [
      ...(await new MikroOrmGameStatsStore(orm.em.fork()).locations([
        "integration-replay-1",
        "other",
      ])),
    ],
    [["integration-replay-1", { matchId, number: 1 }]],
  );

  const response3 = await request("GET", `/matches/${matchId}`);
  const [shown] = response3.json(matchGames).games;

  assert.equal(shown.number, 1);
  assert.deepEqual(shown.ballchasingIds, ["integration-replay-1"]);
  assert.deepEqual(
    shown.teams.map((team) => [team.participantId, team.goals]),
    [
      [participantId, 1],
      [rivalParticipantId, 0],
    ],
  );
  assert.equal(shown.teams[0].players[0].player?.id, playerId);
  assert.equal(shown.teams[1].players[0].player, null);
  assert.equal(shown.teams[1].players[0].name, "Stand-in");
  assert.equal(
    shown.teams[0].players[0].rating,
    rating({
      ...emptyRatingInputs(),
      demolitionsTaken: 1,
      goalDifference: 1,
      goals: 1,
      opponentStrength: -300,
      saves: 2,
      seconds: 305,
      secondsBehindBall: 200,
      secondsOffensiveThird: 60,
      shots: 3,
      smallPadsStolen: 20,
    }),
    "a game rates its players against the strength of their opponents over the event",
  );

  const matchesResult = await new MikroOrmStatsCandidates(orm.em.fork()).matches(tournamentId);
  const candidate = matchesResult.find((match) => match.id === matchId);

  assert.ok(candidate, "the match is a stats candidate");
  assert.deepEqual(candidate.storedReplayIds, ["integration-replay-1"]);
  assert.equal(candidate.participants.length, 2);
  assert.equal(candidate.scores.size, 2);
  assert.equal(candidate.finished, true);
  const eventMatches = await new MikroOrmStatsCandidates(orm.em.fork()).eventMatches(eventId);

  assert.deepEqual(
    eventMatches.map(({ id }) => id),
    matchesResult.map(({ id }) => id),
    "the event holds the stage matches",
  );

  const imports = new MikroOrmStatsImportStore(orm.em.fork());
  await imports.create({
    createdAt: new Date(),
    error: null,
    eventId,
    finishedAt: null,
    groupId: "pilot-group",
    id: "00000000-0000-4000-8000-000000000021",
    items: [],
    processed: 1,
    startedAt: new Date(),
    status: "running",
    total: 3,
  });
  assert.equal(await new MikroOrmStatsImportStore(orm.em.fork()).failUnfinished("restarted"), 1);
  await imports.create({
    createdAt: new Date(Date.now() - 60_000),
    error: null,
    eventId,
    finishedAt: new Date(),
    groupId: "pilot-group",
    id: "00000000-0000-4000-8000-000000000022",
    items: [],
    processed: 0,
    startedAt: new Date(),
    status: "completed",
    total: 0,
  });

  await new MikroOrmStatsImportStore(orm.em.fork()).prune(eventId, 1);

  const response4 = await request("GET", importsUrl, undefined, staffCookie);

  const {
    groupId: listedGroup,
    imports: [listed, ...older],
  } = response4.json(statsImports);

  assert.equal(listedGroup, "pilot-group-2");
  assert.deepEqual(older, [], "pruning keeps the latest import");

  assert.equal(listed.status, "failed");
  assert.equal(listed.error, "restarted");
  assert.equal(listed.processed, 1);

  const em = orm.em.fork();
  const duplicateId = randomUUID();
  em.persist(
    em.create(Player, {
      id: duplicateId,
      name: "KC Veteran Twin",
      slug: duplicateId,
      source: "manual",
      status: "active",
    }),
  );
  await em.flush();
  await new MikroOrmGameStatsStore(orm.em.fork()).save(
    record({
      ballchasingId: "integration-replay-2",
      number: 2,
      players: [
        { ...stat, name: "KC Veteran", platformId: "a", playerId: duplicateId, side: "blue" },
      ],
    }),
  );
  const merges = app.get(RosterMergeService);
  await RequestContext.create(
    orm.em.fork(),
    async () => await merges.mergePlayers(playerId, duplicateId),
  );

  const statRows = async (player: string) => await orm.em.fork().count(MatchGamePlayer, { player });

  assert.equal(await statRows(duplicateId), 0, "a player merge leaves no stats on the duplicate");
  assert.equal(await statRows(playerId), 2, "a player merge moves stats to the kept player");

  const response5 = await request("GET", `/tournaments/${tournamentId}/player-stats`);
  const stageStats = response5.json(playerStats);

  assert.equal(stageStats.games, 2);
  assert.equal(stageStats.unlinkedAccounts, 1, "an unlinked account is counted, not listed");
  assert.equal(stageStats.players.length, 1);
  const [veteran] = stageStats.players;
  assert.equal(veteran.player.id, playerId);
  assert.equal(veteran.games, 2);

  const veteranRows = await orm.em
    .fork()
    .getRepository(MatchGamePlayer)
    .find({ player: playerId, replay: { game: { match: { tournament: tournamentId } } } });

  for (const key of statKeys) {
    assert.equal(
      veteran.totals[key],
      veteranRows.reduce((sum, row) => sum + row[key], 0),
      `${key} totals match the sum of the games`,
    );
  }

  assert.equal(veteran.goalParticipation, 100);

  const response6 = await request("GET", `/tournaments/${tournamentId}`);
  const { event } = response6.json(tournamentBody).tournament;

  const response7 = await request("GET", `/events/${event.slug}/player-stats`);
  assert.deepEqual(
    response7.json(playerStats),
    stageStats,
    "an event of one stage aggregates like the stage",
  );
  await request("GET", `/events/${randomUUID()}/player-stats`, undefined, undefined, 404);

  const overallResponse = await request("GET", "/stats/players");
  const overall = overallResponse.json(playerStats);
  assert.equal(
    overall.players.some((row) => row.player.id === playerId),
    false,
    "the overall leaderboard leaves out a player under the minimum games",
  );
  assert.ok(overall.games >= stageStats.games, "the overall leaderboard counts every stage game");

  const thisYear = new Date().getUTCFullYear();
  const recentResponse = await request("GET", "/stats/players?period=last-3-months");
  const recent = recentResponse.json(playerStats);
  assert.ok(recent.games >= stageStats.games, "the last three months count today's games");
  const thisYearResponse = await request("GET", `/stats/players?period=${thisYear}`);
  assert.ok(
    thisYearResponse.json(playerStats).games >= stageStats.games,
    "the current year counts today's games",
  );
  const lastYearResponse = await request("GET", `/stats/players?period=${thisYear - 1}`);
  assert.ok(
    lastYearResponse.json(playerStats).games <= overall.games - stageStats.games,
    "a past year leaves out today's games",
  );
  await request("GET", "/stats/players?period=2014", undefined, undefined, 400);
  await request("GET", "/stats/players?period=rlcs-x", undefined, undefined, 400);

  const byTeamResponse = await request("GET", "/stats/players?by=team");
  const byTeam = byTeamResponse.json(playerStats);
  assert.equal(byTeam.games, overall.games, "splitting by team counts the same games");
  assert.ok(
    byTeam.players.every(({ teams }) => teams.length === 1),
    "a row split by team lists one team",
  );
  await request("GET", "/stats/players?by=season", undefined, undefined, 400);

  const careerResponse = await request("GET", `/player/${playerId}/stats`);
  const career = careerResponse.json(playerCareer);
  const careerEvent = career.events.find((line) => line.event.id === event.id);
  assert.deepEqual(
    careerEvent && { ...careerEvent, lastPlayedAt: null },
    {
      event: { id: event.id, name: event.name, slug: event.slug },
      games: veteran.games,
      goalParticipation: veteran.goalParticipation,
      lastPlayedAt: null,
      perGame: veteran.perGame,
      rating: veteran.rating,
      shootingPercentage: veteran.shootingPercentage,
      teams: veteran.teams,
      totals: veteran.totals,
    },
    "a player's event line matches their stage stats",
  );
  assert.equal(
    career.career.games,
    career.events.reduce((sum, line) => sum + line.games, 0),
    "the career sums every event",
  );

  const pastCareerResponse = await request(
    "GET",
    `/player/${playerId}/stats?period=${thisYear - 1}`,
  );

  assert.equal(
    pastCareerResponse.json(playerCareer).events.some((line) => line.event.id === event.id),
    false,
    "a past year leaves out the events played today",
  );

  const [stage] = z
    .tuple([z.object({ format: z.enum(["1v1", "2v2", "3v3"]), type: z.string().nullable() })])
    .parse(
      await orm.em
        .fork()
        .getConnection()
        .execute("select format, type from tournament where id = ?", [tournamentId]),
    );

  const playsEvent = async (query: string) => {
    const filteredCareer = await request("GET", `/player/${playerId}/stats?${query}`);

    return filteredCareer.json(playerCareer).events.some((line) => line.event.id === event.id);
  };

  const otherFormat = stage.format === "1v1" ? "2v2" : "1v1";
  const ownVenue = stage.type === "offline" ? "lan" : "online";
  const otherVenue = ownVenue === "lan" ? "online" : "lan";

  assert.equal(await playsEvent(`format=${stage.format}`), true, "a format counts its stages");
  assert.equal(await playsEvent(`format=${otherFormat}`), false, "a format leaves out the others");
  assert.equal(
    await playsEvent(`venue=${ownVenue}`),
    true,
    "a venue counts its stages, and a stage without a type counts as online",
  );
  assert.equal(await playsEvent(`venue=${otherVenue}`), false, "a venue leaves out the others");
  const formatResponse = await request("GET", `/stats/players?format=${stage.format}`);
  assert.ok(
    formatResponse.json(playerStats).games >= stageStats.games,
    "the leaderboard of a format counts its stage games",
  );

  const isRanked = async (query: string) => {
    const ranking = await request("GET", `/stats/players?minGames=1&${query}`);

    return ranking.json(playerStats).players.some((row) => row.player.id === playerId);
  };

  const [sides] = z
    .tuple([z.object({ opponent: z.string(), played_on: z.string(), team: z.string() })])
    .rest(z.unknown())
    .parse(
      await orm.em
        .fork()
        .getConnection()
        .execute(
          `select own.slug as team, other.slug as opponent,
            to_char(coalesce(r.played_at, m.begin_at, t.begin_at) at time zone 'utc', 'YYYY-MM-DD')
              as played_on
          from match_game_player p
          join match_game_replay r on r.id = p.replay_id
          join match_game g on g.id = r.game_id
          join match m on m.id = g.match_id
          join tournament t on t.id = m.tournament_id
          join tournament_participant blue on blue.id = g.blue_participant_id
          join tournament_participant orange on orange.id = g.orange_participant_id
          join team own on own.id = case when p.side = 'blue' then blue.team_id else orange.team_id end
          join team other
            on other.id = case when p.side = 'blue' then orange.team_id else blue.team_id end
          where p.player_id = ? and t.id = ?
          order by played_on`,
          [playerId, tournamentId],
        ),
    );

  assert.equal(await isRanked("period=all"), true, "a lower minimum lists the player");
  assert.equal(await isRanked(`team=${sides.team}`), true, "a team counts its own players");
  assert.equal(await isRanked(`team=${sides.opponent}`), false, "a team leaves out its opponents");
  assert.equal(await isRanked(`opponent=${sides.opponent}`), true, "an opponent counts its games");
  assert.equal(await isRanked(`opponent=${sides.team}`), false, "a team never plays itself");
  assert.equal(await isRanked("team=nobody"), false, "an unknown team has no games");
  assert.equal(
    await isRanked(`since=${sides.played_on}&until=${sides.played_on}`),
    true,
    "custom dates count both of their days",
  );
  assert.equal(await isRanked("until=2015-07-01"), false, "custom dates leave out later games");
  assert.equal(await playsEvent(`opponent=${sides.opponent}`), true, "a career has an opponent");
  assert.equal(await playsEvent(`opponent=${sides.team}`), false, "a career filters its opponent");
  await request("GET", `/player/${playerId}/heatmap?opponent=${sides.opponent}`);
  await request("GET", "/stats/players?since=yesterday", undefined, undefined, 400);
  await request("GET", "/stats/players?minGames=0", undefined, undefined, 400);
  await request("GET", "/stats/players?format=4v4", undefined, undefined, 400);
  await request("GET", "/stats/players?venue=offline", undefined, undefined, 400);
  await request("GET", `/player/${playerId}/stats?venue=lan-party`, undefined, undefined, 400);
  await request("GET", "/player/not-a-uuid/stats", undefined, undefined, 400);
  await request("GET", `/player/${playerId}/stats?period=soon`, undefined, undefined, 400);

  const linksUrl = `/tournaments/${tournamentId}/stats-players`;
  await request("GET", linksUrl, undefined, undefined, 401);
  await request("GET", linksUrl, undefined, memberCookie, 403);
  await request(
    "PUT",
    `${linksUrl}/link`,
    { platform: "steam", platformId: "s-renamed", playerId },
    memberCookie,
    403,
  );

  const otherId = randomUUID();
  const twinId = randomUUID();
  const setup = orm.em.fork();
  setup.persist([
    setup.create(Player, {
      id: otherId,
      name: "Rival Regular",
      slug: otherId,
      source: "manual",
      status: "active",
    }),
    setup.create(Player, {
      id: twinId,
      name: "Rival Twin",
      slug: twinId,
      source: "manual",
      status: "active",
    }),
  ]);
  await setup.flush();

  const rival = await setup.findOneOrFail(TournamentParticipant, rivalParticipantId, {
    populate: ["players"],
  });

  rival.players.add(setup.getReference(Player, otherId));
  await setup.flush();

  const saveGame = async (
    number: number,
    players: GamePlayerRecord[],
    learnedLinks: PlayerLink[] = [],
  ) =>
    await new MikroOrmGameStatsStore(orm.em.fork()).save(
      record({ ballchasingId: `integration-replay-${number}`, learnedLinks, number, players }),
    );

  const steam = (
    platformId: string,
    name: string,
    side: Side,
    rowPlayerId: string | null = null,
  ) => ({
    ...stat,
    name,
    platform: "steam",
    platformId,
    playerId: rowPlayerId,
    side,
  });

  const linkOf = async (platformId: string) => {
    const findOneResult = await orm.em
      .fork()
      .findOne(PlayerPlatformLink, { platform: "steam", platformId });

    return findOneResult?.player.id ?? null;
  };

  const rowPlayers = async (platformId: string) => {
    const findResult = await orm.em
      .fork()
      .find(MatchGamePlayer, { platform: "steam", platformId }, { orderBy: { name: "ASC" } });

    return findResult.map((row) => row.player?.id ?? null);
  };

  await saveGame(3, [steam("s-learn", "Old Name", "blue"), steam("s-renamed", "Racer", "orange")]);
  await saveGame(
    4,
    [steam("s-learn", "KC Veteran", "blue", playerId)],
    [{ platform: "steam", platformId: "s-learn", playerId }],
  );
  assert.equal(await linkOf("s-learn"), playerId, "a unique name match teaches a link");
  assert.deepEqual(
    await rowPlayers("s-learn"),
    [playerId, playerId],
    "learning links earlier unlinked rows of the account",
  );

  const accounts = async () => {
    const response8 = await request("GET", linksUrl, undefined, staffCookie);

    return response8.json(statsPlayerAccounts);
  };

  const known = await accounts();
  const unlinked = known.players.filter((account) => account.player === null);
  assert.deepEqual(unlinked, [
    {
      games: 1,
      name: "Racer",
      platform: "steam",
      platformId: "s-renamed",
      player: null,
      team: { name: unlinked[0].team.name, participantId: rivalParticipantId },
    },
  ]);
  assert.equal(
    known.players.find((account) => account.platformId === "s-learn")?.player?.id,
    playerId,
    "linked accounts are listed with their player so a wrong link can be corrected",
  );
  assert.ok(
    !known.players.some((account) => account.name === "Stand-in"),
    "rows without a platform id cannot be linked and are not listed",
  );

  const rosterIds = (participant: string) => {
    const roster = known.rosters.find((entry) => entry.participantId === participant);
    assert.ok(roster, "the participant has a roster");

    return roster.players.map((player) => player.id);
  };

  assert.ok(rosterIds(rivalParticipantId).includes(otherId));
  assert.ok(
    rosterIds(participantId).includes(playerId),
    "every roster of the tournament is offered",
  );

  const link = async (body: StatsPlayerLinkInput, status?: number) =>
    await request("PUT", `${linksUrl}/link`, body, staffCookie, status);

  await link({ platform: "steam", platformId: " ", playerId }, 400);
  await link({ platform: "steam", platformId: "s-renamed", playerId: twinId }, 400);

  const linkResult2 = await link(
    { platform: "steam", platformId: "s-renamed", playerId: randomUUID() },
    400,
  );

  const outsider = linkResult2.json(errorBody);

  assert.equal(outsider.code, "player_not_on_tournament_roster");
  await request(
    "PUT",
    `/tournaments/${randomUUID()}/stats-players/link`,
    { platform: "steam", platformId: "s-renamed", playerId },
    staffCookie,
    404,
  );
  assert.equal(await linkOf("s-renamed"), null, "a rejected link writes nothing");

  const linkResult3 = await link({ platform: "steam", platformId: "s-renamed", playerId: otherId });
  assert.deepEqual(linkResult3.json(linkResult), {
    link: { platform: "steam", platformId: "s-renamed", playerId: otherId },
    linkedRows: 1,
  });
  const linkResult4 = await link({ platform: "steam", platformId: "s-learn", playerId: otherId });
  assert.deepEqual(
    linkResult4.json(linkResult).linkedRows,
    2,
    "a staff link repoints rows already linked to another player",
  );
  assert.equal(await linkOf("s-learn"), otherId, "a staff link replaces the previous one");
  assert.deepEqual(await rowPlayers("s-learn"), [otherId, otherId]);

  const sharedAccount = { platform: "steam", platformId: "s-learn", playerId };
  const gameLinkError = await link({ ...sharedAccount, gameNumber: 3 }, 400);
  assert.equal(gameLinkError.json(errorBody).code, "game_without_match");
  const absentLinkError = await link({ ...sharedAccount, gameNumber: 9, matchId }, 400);
  assert.equal(absentLinkError.json(errorBody).code, "account_not_in_match");

  const gameLink = await link({ ...sharedAccount, gameNumber: 3, matchId });
  assert.equal(gameLink.json(linkResult).linkedRows, 1, "a game link repoints that game only");
  assert.equal(await linkOf("s-learn"), otherId, "a game link keeps the account's link");
  assert.deepEqual(await rowPlayers("s-learn"), [otherId, playerId]);

  const relink = await link({ platform: "steam", platformId: "s-learn", playerId: otherId });
  assert.equal(relink.json(linkResult).linkedRows, 1);
  assert.deepEqual(
    await rowPlayers("s-learn"),
    [otherId, playerId],
    "a staff link keeps rows tied to a player other than the previous link's",
  );
  const accountsResult = await accounts();
  assert.deepEqual(
    accountsResult.players.filter((account) => account.player === null),
    [],
  );

  await saveGame(
    5,
    [steam("s-learn", "KC Veteran", "blue", playerId)],
    [{ platform: "steam", platformId: "s-learn", playerId }],
  );
  assert.equal(await linkOf("s-learn"), otherId, "learning never overwrites an existing link");

  const response9 = await request("GET", `/matches/${matchId}`);
  const { games } = response9.json(matchGames);

  const thirdGame = games.find((shownGame) => shownGame.number === 3);
  assert.ok(thirdGame, "game 3 is shown");

  const repaired = thirdGame.teams
    .flatMap((team) => team.players)
    .find((row) => row.name === "Racer");

  assert.ok(repaired, "the renamed racer is shown");
  assert.deepEqual(repaired.player, {
    id: otherId,
    name: "Rival Regular",
    nationality: null,
    slug: otherId,
  });
  assert.ok(!JSON.stringify(games).includes("s-renamed"), "the public match omits platform ids");

  const twinLink = orm.em.fork();
  twinLink.persist(
    twinLink.create(PlayerPlatformLink, {
      platform: "steam",
      platformId: "s-twin",
      player: twinId,
    }),
  );
  await twinLink.flush();
  await RequestContext.create(
    orm.em.fork(),
    async () => await merges.mergePlayers(otherId, twinId),
  );
  assert.equal(await linkOf("s-twin"), otherId, "a player merge moves links to the kept player");

  const gamesUrl = `/tournaments/${tournamentId}/stats-games`;

  const attach = {
    blueParticipantId: participantId,
    gameNumber: 6,
    matchId,
    replay: "0d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  };

  await request("GET", gamesUrl, undefined, undefined, 401);
  await request("GET", gamesUrl, undefined, memberCookie, 403);
  await request("POST", gamesUrl, attach, memberCookie, 403);
  await request("DELETE", `${gamesUrl}/${matchId}/3`, undefined, memberCookie, 403);
  const response10 = await request("POST", gamesUrl, attach, staffCookie, 500);
  assert.equal(response10.json(errorBody).code, "ballchasing_not_configured");
  const response11 = await request("GET", gamesUrl, undefined, staffCookie);
  assert.deepEqual(
    response11
      .json(storedGames)
      .games.map((stored) => [stored.matchId, stored.number, stored.replays[0]?.ballchasingId]),
    [1, 2, 3, 4, 5].map((number) => [matchId, number, `integration-replay-${number}`]),
  );

  const store = () => new MikroOrmGameStatsStore(orm.em.fork());

  const response12 = await request("GET", `/tournaments/${tournamentId}`);
  const { tournament } = response12.json(tournamentBody);

  const teamName = (id: string) =>
    tournament.participants.find((entry) => entry.id === id)?.team?.name;

  assert.deepEqual(await store().attachment("integration-replay-3"), {
    matchId,
    number: 3,
    teams: [teamName(participantId), teamName(rivalParticipantId)],
    tournamentName: tournament.name,
  });
  assert.equal(await store().attachment("never-attached"), null);

  const response13 = await request("DELETE", `${gamesUrl}/${matchId}/3`, undefined, staffCookie);
  const removed = response13.json(deletedGame);

  assert.deepEqual(
    [removed.number, removed.replays.map((replay) => replay.ballchasingId)],
    [3, ["integration-replay-3"]],
  );
  assert.equal(await rowPlayers("s-renamed").then((rows) => rows.length), 0, "player rows go too");
  assert.deepEqual(
    [...(await store().excluded(["integration-replay-3", "integration-replay-4"]))],
    ["integration-replay-3"],
  );
  const locationsResult = await store().locations(["integration-replay-3", "integration-replay-4"]);
  assert.deepEqual([...locationsResult.keys()], ["integration-replay-4"]);
  await request("DELETE", `${gamesUrl}/${matchId}/3`, undefined, staffCookie, 404);
  await request(
    "DELETE",
    `/tournaments/${randomUUID()}/stats-games/${matchId}/4`,
    undefined,
    staffCookie,
    404,
  );

  const matchesResult2 = await new MikroOrmStatsCandidates(orm.em.fork()).matches(tournamentId);
  const candidateAfter = matchesResult2.find((match) => match.id === matchId);

  assert.ok(candidateAfter, "the match is still a stats candidate");
  assert.ok(!candidateAfter.storedReplayIds.includes("integration-replay-3"));

  await saveGame(3, [steam("s-renamed", "Racer", "orange", otherId)]);
  const excludedResult = await store().excluded(["integration-replay-3"]);
  assert.equal(excludedResult.size, 0, "attaching a removed replay again clears its exclusion");

  const transferId = randomUUID();
  const transferSetup = orm.em.fork();
  transferSetup.persist(
    transferSetup.create(Player, {
      id: transferId,
      name: "Transfer Regular",
      slug: transferId,
      source: "manual",
      status: "active",
    }),
  );
  await transferSetup.flush();

  await mapSequentially(Array.from({ length: 10 }), async (_, index) => {
    await saveGame(11 + index, [
      steam("s-transfer", "Transfer Regular", index < 5 ? "blue" : "orange", transferId),
    ]);
  });

  const { RedisService } = await import("../../src/infrastructure/redis/redis.service.ts");

  await app.get(RedisService).deleteByPrefix("player-stats:overall:");

  const overallResponse2 = await request("GET", "/stats/players");

  const transfer = overallResponse2
    .json(playerStats)
    .players.find((row) => row.player.id === transferId);

  assert.ok(transfer, "a player regular over two teams makes the leaderboard");
  assert.equal(transfer.games, 10, "the leaderboard sums a player over every team");
  assert.deepEqual(
    new Set(transfer.teams.map(({ name }) => name)),
    new Set([teamName(participantId), teamName(rivalParticipantId)]),
    "a player row lists each team played for",
  );

  const byTeamResponse2 = await request("GET", "/stats/players?by=team");
  assert.equal(
    byTeamResponse2.json(playerStats).players.some((row) => row.player.id === transferId),
    false,
    "split by team, the minimum games applies to each team",
  );

  const stageStatsUrl = `/tournaments/${tournamentId}/player-stats`;
  const beforeSplit = await request("GET", stageStatsUrl);
  const stageBefore = beforeSplit.json(stageTotals);

  const veteranBefore = stageBefore.players.find((row) => row.player.id === playerId);
  const splitFirst = randomUUID();
  const splitSecond = randomUUID();
  const veteranLine = { ...stat, goals: 1, name: "KC Veteran", platformId: "a", playerId };
  const standInLine = { ...stat, goals: 1, name: "Stand-in", platformId: null, playerId: null };

  await store().save({
    blueParticipantId: participantId,
    learnedLinks: [],
    matchId,
    number: 30,
    orangeParticipantId: rivalParticipantId,
    replays: [
      {
        ballchasingId: splitFirst,
        blueGoals: 1,
        orangeGoals: 1,
        playedAt: new Date("2026-06-01T18:00:00Z"),
        players: [
          { ...veteranLine, side: "blue" },
          { ...standInLine, side: "orange" },
        ],
        rocketLeagueId: "RL-split-1",
      },
      {
        ballchasingId: splitSecond,
        blueGoals: 0,
        orangeGoals: 1,
        playedAt: new Date("2026-06-01T18:10:00Z"),
        players: [
          { ...veteranLine, goals: 0, side: "blue" },
          { ...standInLine, side: "orange" },
        ],
        rocketLeagueId: "RL-split-2",
      },
    ],
  });

  const splitMatch = await request("GET", `/matches/${matchId}`);

  const splitShown = splitMatch.json(matchGames).games.find((shownGame) => shownGame.number === 30);

  assert.ok(splitShown, "a game split over two replays is shown once");
  assert.deepEqual(splitShown.ballchasingIds, [splitFirst, splitSecond]);
  assert.deepEqual(
    splitShown.teams.map((team) => [team.goals, team.players.length]),
    [
      [1, 1],
      [2, 1],
    ],
    "the game sums its replays and merges each player's rows",
  );

  const splitGames = await request("GET", gamesUrl, undefined, staffCookie);

  const splitListed = splitGames.json(storedGames).games.find((stored) => stored.number === 30);

  assert.deepEqual(
    splitListed?.replays.map((replay) => replay.ballchasingId),
    [splitFirst, splitSecond],
  );

  const afterSplit = await request("GET", stageStatsUrl);
  const stageAfter = afterSplit.json(stageTotals);

  const veteranAfter = stageAfter.players.find((row) => row.player.id === playerId);

  assert.equal(stageAfter.games, stageBefore.games + 1, "a split game counts once");
  assert.equal(veteranAfter?.games, (veteranBefore?.games ?? 0) + 1);
  assert.equal(veteranAfter?.totals.goals, (veteranBefore?.totals.goals ?? 0) + 1);

  const replaysUrl = `${gamesUrl}/${matchId}/30/replays`;
  const segment = { blueParticipantId: participantId, replay: splitSecond };

  await request("POST", replaysUrl, segment, memberCookie, 403);
  await request("DELETE", `${replaysUrl}/${splitSecond}`, undefined, memberCookie, 403);
  const unconfiguredAppend = await request("POST", replaysUrl, segment, staffCookie, 500);
  assert.equal(unconfiguredAppend.json(errorBody).code, "ballchasing_not_configured");

  const splitRemoved = await request(
    "DELETE",
    `${replaysUrl}/${splitSecond}`,
    undefined,
    staffCookie,
  );

  assert.deepEqual(
    splitRemoved.json(deletedGame).replays.map((replay) => replay.ballchasingId),
    [splitFirst],
    "removing a replay keeps the game's other replays",
  );
  const secondExcluded = await store().excluded([splitFirst, splitSecond]);
  assert.deepEqual([...secondExcluded], [splitSecond]);

  const lastReplay = await request(
    "DELETE",
    `${replaysUrl}/${splitFirst}`,
    undefined,
    staffCookie,
    409,
  );

  assert.equal(lastReplay.json(errorBody).code, "last_game_replay");
  await request("DELETE", `${replaysUrl}/${splitSecond}`, undefined, staffCookie, 404);

  await request("DELETE", `${gamesUrl}/${matchId}/30`, undefined, staffCookie);
  const splitExcluded = await store().excluded([splitFirst, splitSecond]);
  assert.equal(splitExcluded.size, 2, "removing a split game excludes every replay");
};
