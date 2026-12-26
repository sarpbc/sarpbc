import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { forumPostPath, forumPostSlug, playerStatsPath } from "@sarpbc/utils";
import { z } from "zod";
import { byText } from "./support.mts";
import type { Application, Orm, Request } from "./support.mts";

export interface SitemapContext {
  app: Application;
  orm: Orm;
  request: Request;
  tournament: { id: string; slug: string; event: { slug: string } };
}

const matchBody = z.object({ match: z.object({ slug: z.string() }) });

const staffTournamentsBody = z.object({ tournaments: z.array(z.object({ id: z.string() })) });

const rankedPlayers = z.object({
  players: z.array(z.object({ player: z.object({ slug: z.string() }) })),
});

const sitemapEntries = z.array(z.object({ lastmod: z.string().nullable(), path: z.string() }));

interface PageChangesContext extends Pick<SitemapContext, "app" | "orm" | "tournament"> {
  coachingId: string;
  finishedId: string;
  matchIds: string[];
  mergedPlayerSlugs: string[];
  noTeamsId: string;
  sideSlugs: string[];
  stageId: string;
  teamSlug: string;
  winnerId: string;
}

const HOUR_MS = 60 * 60 * 1000;

const byNumber = (a: number, b: number) => a - b;

const verifyPageChanges = async ({
  app,
  coachingId,
  finishedId,
  matchIds,
  mergedPlayerSlugs,
  noTeamsId,
  orm,
  sideSlugs,
  stageId,
  teamSlug,
  tournament,
  winnerId,
}: PageChangesContext) => {
  const { SitemapStore } =
    await import("../../src/sitemap/infrastructure/persistence/sitemap.store.ts");

  const { RedisService } = await import("../../src/infrastructure/redis/redis.service.ts");

  const store = new SitemapStore(orm.em.fork());
  const beforeWrites = new Date(Date.now() - HOUR_MS);
  const afterWrites = new Date(Date.now() + HOUR_MS);
  const touchedMatches = await store.touchedMatches(beforeWrites);
  const touchedIds = new Set(touchedMatches.map(({ id }) => id));

  assert.deepEqual(
    matchIds.filter((id) => !touchedIds.has(id)),
    [],
    "every match written within the hour is touched",
  );

  const touchedFinished = touchedMatches.find(({ id }) => id === finishedId);
  assert.equal(touchedFinished?.status, "finished");
  assert.equal(touchedFinished?.winnerId, winnerId);
  assert.deepEqual(touchedFinished?.scores.toSorted(byNumber), [1, 4]);
  assert.deepEqual(touchedFinished?.teamSlugs.toSorted(byText), sideSlugs.toSorted(byText));
  assert.equal(touchedFinished?.tournament.event.slug, tournament.event.slug);
  assert.deepEqual(touchedMatches.find(({ id }) => id === noTeamsId)?.teamSlugs, []);

  assert.deepEqual(
    await store.touchedMatches(afterWrites),
    [],
    "a match written before the window is left out",
  );

  const touchedStages = await store.touchedStages(beforeWrites);
  const touchedStage = touchedStages.find(({ id }) => id === stageId);
  assert.equal(touchedStage?.eventSlug, tournament.event.slug);
  assert.equal(touchedStage?.slug, tournament.slug);
  assert.equal(touchedStage?.hasMatches, true);
  assert.equal(touchedStage?.beginAt?.toISOString(), "2026-01-10T12:00:00.000Z");
  assert.deepEqual(await store.touchedStages(afterWrites), []);

  const contractRows = await store.contracts();
  const coachingRow = contractRows.find(({ id }) => id === coachingId);
  assert.equal(coachingRow?.playerSlug, "sitemap-coach");
  assert.equal(coachingRow?.teamSlug, teamSlug);
  assert.equal(coachingRow?.role, "coach");
  assert.equal(coachingRow?.endDate, null);
  assert.equal(coachingRow?.startDate.toISOString().slice(0, 10), "2000-01-01");
  const mergedSlugs = new Set(mergedPlayerSlugs);

  assert.ok(
    contractRows.every(({ playerSlug }) => !mergedSlugs.has(playerSlug)),
    "a merged player's contracts moved to the kept player",
  );

  const redis = app.get(RedisService);
  const key = `integration:${randomUUID()}`;
  assert.deepEqual(await redis.hashGet(key, ["first", "never-written"]), [null, null]);
  await redis.hashSet(key, new Map([["first", "old"]]));
  await redis.hashSet(key, new Map([["first", "new"]]));
  assert.deepEqual(await redis.hashGet(key, ["first"]), ["new"]);
  assert.deepEqual(await redis.hashGet(key, []), []);
  await redis.hashSet(key, new Map());
  await redis.delete(key);
};

export const verifySitemap = async ({ app, orm, request, tournament }: SitemapContext) => {
  const { Match } = await import("../../src/tournament/infrastructure/persistence/match.entity.ts");

  const { MatchResult } =
    await import("../../src/tournament/infrastructure/persistence/match-result.entity.ts");

  const { Tournament } =
    await import("../../src/tournament/infrastructure/persistence/tournament.entity.ts");

  const { TournamentParticipant } =
    await import("../../src/tournament/infrastructure/persistence/tournament-participant.entity.ts");

  const { Contract } =
    await import("../../src/roster/infrastructure/persistence/contract.entity.ts");

  const { Player } = await import("../../src/roster/infrastructure/persistence/player.entity.ts");
  const { Team } = await import("../../src/roster/infrastructure/persistence/team.entity.ts");

  const { Post } = await import("../../src/forum/infrastructure/persistence/post.entity.ts");
  const { Topic } = await import("../../src/forum/infrastructure/persistence/topic.entity.ts");
  const { User } = await import("../../src/user/infrastructure/persistence/user.entity.ts");

  type TournamentParticipantRow = InstanceType<typeof TournamentParticipant>;

  const em = orm.em.fork();
  const stage = await em.findOneOrFail(Tournament, { id: tournament.id });

  const addMatch = (name: string, status: string, participants: TournamentParticipantRow[]) => {
    const match = new Match();
    Object.assign(match, { name, status, tournament: stage });
    match.participants.set(participants);
    em.persist(match);

    return match;
  };

  const participants = await em.find(
    TournamentParticipant,
    { tournament: stage },
    { populate: ["team"] },
  );

  assert.ok(participants.length >= 2, "the stage has two teams to play a listed match");
  const tbdTeam = new Team();
  Object.assign(tbdTeam, { name: " tbd ", slug: "sitemap-tbd-team" });
  em.persist(tbdTeam);
  const tbdParticipant = new TournamentParticipant();
  Object.assign(tbdParticipant, { team: tbdTeam, tournament: stage });
  em.persist(tbdParticipant);
  const listed = addMatch("Sitemap Listed", "not_started", participants.slice(0, 2));
  const noTeams = addMatch("Sitemap No Teams", "not_started", []);
  const oneTeam = addMatch("Sitemap One Team", "not_started", participants.slice(0, 1));
  const tbd = addMatch("Sitemap TBD", "not_started", [participants[0], tbdParticipant]);
  const canceled = addMatch("Sitemap Canceled", "canceled", participants.slice(0, 2));
  const finished = addMatch("Sitemap Finished", "finished", participants.slice(0, 2));
  const finishedEndAt = new Date("2021-03-14T20:00:00.000Z");
  finished.endAt = finishedEndAt;
  const [, winner] = participants;
  finished.winner = winner;

  const finishedResults = [1, 4].map((score, side) => {
    const result = new MatchResult();
    Object.assign(result, { match: finished, participant: participants[side], score });

    return result;
  });

  em.persist(finishedResults);
  const emptyPlayer = new Player();
  Object.assign(emptyPlayer, { name: "Sitemap Empty Player", slug: "sitemap-empty-player" });
  em.persist(emptyPlayer);
  const coach = new Player();
  Object.assign(coach, { name: "Sitemap Coach", nationality: " zz ", slug: "sitemap-coach" });
  const coaching = new Contract();
  Object.assign(coaching, {
    endDate: null,
    player: coach,
    role: "coach",
    startDate: new Date("2000-01-01"),
    team: participants[0].team,
  });
  em.persist([coach, coaching]);
  const [author] = await em.getRepository(User).findAll({ limit: 1 });
  const [topic] = await em.getRepository(Topic).findAll({ limit: 1 });
  const post = new Post();
  Object.assign(post, {
    author,
    content: "Sitemap post",
    id: randomUUID(),
    title: "Sitemap Forum Post",
    topic,
  });
  em.persist([post]);
  const stageBeginAt = stage.beginAt;
  stage.beginAt = new Date("2026-01-10T12:00:00Z");
  await em.flush();

  const entries = async (kind: string) => {
    const response = await request("GET", `/sitemap/${kind}`);

    return response.json(sitemapEntries);
  };

  const paths = async (kind: string) => {
    const list = await entries(kind);

    return list.map(({ path }) => path);
  };

  const stages = await paths("tournaments");
  assert.ok(stages.includes(`/tournaments/${tournament.event.slug}`));
  assert.ok(stages.includes(`/tournaments/${tournament.event.slug}/${tournament.slug}`));

  const matchEntries = await entries("matches");
  const matches = matchEntries.map(({ path }) => path);
  const publicIds = new Set(matches.map((path) => Number(path.split("/")[2])));
  assert.ok(publicIds.has(listed.publicId));

  for (const excluded of [noTeams, oneTeam, tbd, canceled]) {
    assert.ok(!publicIds.has(excluded.publicId), `${excluded.name} stays out of the sitemap`);
  }

  const finishedEntry = matchEntries.find(({ path }) =>
    path.startsWith(`/matches/${finished.publicId}/`),
  );

  assert.equal(
    finishedEntry?.lastmod,
    finishedEndAt.toISOString(),
    "a finished match is dated by its end",
  );

  const response2 = await request("GET", `/matches/${listed.publicId}`);
  const { match } = response2.json(matchBody);
  assert.ok(matches.includes(`/matches/${listed.publicId}/${match.slug}`), "the slug is canonical");

  const players = await paths("players");
  assert.ok(!players.includes("/player/sitemap-empty-player"));
  const leaderboard = await request("GET", "/stats/players");
  const ranked = leaderboard.json(rankedPlayers).players.map(({ player }) => player.slug);

  assert.deepEqual(
    players.filter((path) => path.startsWith("/stats/players/")).toSorted(),
    ranked.map((slug) => playerStatsPath(slug)).toSorted(),
    "the sitemap lists the stats page of each leaderboard player",
  );

  const mergedPlayers = await em.getRepository(Player).find({ mergedInto: { $ne: null } });
  assert.ok(mergedPlayers.length > 0, "the scenario runs after a player merge");

  for (const { slug } of mergedPlayers) {
    assert.ok(!players.includes(`/player/${slug}`));
  }

  const staff = await paths("staff");
  assert.ok(staff.includes("/staff/sitemap-coach"));
  assert.ok(!staff.includes("/staff/sitemap-empty-player"));

  const response3 = await request("GET", `/player/${coach.id}/staff-tournaments`);
  const { tournaments: coached } = response3.json(staffTournamentsBody);

  assert.ok(
    coached.some(({ id }) => id === stage.id),
    "a staff tenure covers its team's stage",
  );

  const teams = await paths("teams");
  const firstTeam = participants[0].team;
  assert.ok(firstTeam, "the participant has a team");
  const teamSlug = firstTeam.slug;
  assert.ok(teams.includes(`/team/${teamSlug}`));
  const mergedTeams = await em.getRepository(Team).find({ mergedInto: { $ne: null } });
  assert.ok(mergedTeams.length > 0, "the scenario runs after a team merge");

  for (const { slug } of mergedTeams) {
    assert.ok(!teams.includes(`/team/${slug}`));
  }

  const countries = await paths("countries");
  assert.ok(countries.includes("/countries/zz"), "a padded lowercase nationality is normalized");
  const posts = await em.getRepository(Post).findAll();
  assert.ok(posts.includes(post));
  const forum = await paths("forum");

  assert.deepEqual(
    forum.toSorted(),
    posts.map(({ publicId, title }) => forumPostPath(publicId, forumPostSlug(title))).toSorted(),
  );

  await request("GET", "/sitemap/bogus", undefined, undefined, 404);

  await verifyPageChanges({
    app,
    coachingId: coaching.id,
    finishedId: finished.id,
    matchIds: [listed, noTeams, oneTeam, tbd, canceled, finished].map(({ id }) => id),
    mergedPlayerSlugs: mergedPlayers.map(({ slug }) => slug),
    noTeamsId: noTeams.id,
    orm,
    sideSlugs: participants.slice(0, 2).flatMap(({ team }) => (team ? [team.slug] : [])),
    stageId: stage.id,
    teamSlug,
    tournament,
    winnerId: winner.id,
  });

  em.remove([
    ...finishedResults,
    listed,
    noTeams,
    oneTeam,
    tbd,
    canceled,
    finished,
    tbdParticipant,
    tbdTeam,
    emptyPlayer,
    coaching,
    coach,
    post,
  ]);
  stage.beginAt = stageBeginAt;
  await em.flush();
};
