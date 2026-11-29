import assert from "node:assert/strict";
import { z } from "zod";
import { mapSequentially } from "../../src/common/application/sequentially.ts";
import type { Payload, Request } from "./support.mts";

const identified = z.looseObject({ id: z.string() });

const stageMatch = z.looseObject({
  id: z.string(),
  name: z.string(),
  numberOfGames: z.number().nullable(),
  previousMatches: z.array(
    z.object({
      previousMatch: z.string(),
      slot: z.union([z.literal(0), z.literal(1)]),
      type: z.enum(["winner", "loser"]),
    }),
  ),
  sides: z.tuple([z.string().nullable(), z.string().nullable()]),
  status: z.string().nullable(),
});

const stageBody = z.object({
  tournament: z.looseObject({
    id: z.string(),
    matches: z.array(stageMatch),
    participants: z.array(z.looseObject({ id: z.string(), players: z.array(identified) })),
  }),
});

interface Link {
  previousMatchId: string;
  type: "winner" | "loser";
  slot?: 0 | 1;
}

const winnerOf = (previousMatchId: string, slot?: 0 | 1) =>
  ({ previousMatchId, slot, type: "winner" }) satisfies Link;

const loserOf = (previousMatchId: string, slot?: 0 | 1) =>
  ({ previousMatchId, slot, type: "loser" }) satisfies Link;

const pairs = <T,>(items: readonly T[]) =>
  items.flatMap((item, index) => {
    const next = items[index + 1];

    return index % 2 === 0 && next !== undefined ? [[item, next] as const] : [];
  });

interface DoubleEliminationContext {
  request: Request;
  staffCookie: string;
  competition: { matchId: string };
}

export const verifyDoubleEliminationBracket = async ({
  request,
  staffCookie,
  competition,
}: DoubleEliminationContext) => {
  const players = await mapSequentially(
    Array.from({ length: 24 }, (_, index) => `Fake Kick-Off Seed ${index + 1}`),
    async (name) => {
      const response = await request("POST", "/player", { name }, staffCookie, 201);

      return response.json(z.object({ player: identified })).player;
    },
  );

  const created = await request(
    "POST",
    "/tournaments",
    {
      format: "1v1",
      hasBracket: true,
      name: "Fake Kick-Off Playoffs",
      playerParticipants: players.map(({ id }) => [id]),
    },
    staffCookie,
    201,
  );

  const stage = created.json(stageBody).tournament;

  const seeds = players.map((player) => {
    const entry = stage.participants.find(
      (participant) => participant.players[0]?.id === player.id,
    );

    assert.ok(entry, "every seed entered the stage");

    return entry.id;
  });

  const create = async (body: Payload, status = 201) => {
    const response = await request(
      "POST",
      `/tournaments/${stage.id}/matches`,
      body,
      staffCookie,
      status,
    );

    return status === 201 ? response.json(z.object({ match: identified })).match.id : "";
  };

  const upperRound1 = await mapSequentially(
    pairs(seeds.slice(8)),
    async ([first, second], index) =>
      await create({
        name: `Upper Round 1 · Match ${index + 1}`,
        numberOfGames: 5,
        participantIds: [first, second],
      }),
  );

  const upperRound2 = await mapSequentially(
    upperRound1,
    async (feeder, index) =>
      await create({
        name: `Upper Round 2 · Match ${index + 1}`,
        numberOfGames: 5,
        participantIds: [seeds[index]],
        previousMatches: [winnerOf(feeder)],
      }),
  );

  const createRound = async (name: string, feeders: readonly (readonly [Link, Link])[]) =>
    await mapSequentially(
      feeders,
      async (links, index) =>
        await create({
          name: `${name} · Match ${index + 1}`,
          participantIds: [],
          previousMatches: links,
        }),
    );

  const winners = (ids: readonly string[]) =>
    pairs(ids).map(([first, second]) => [winnerOf(first), winnerOf(second)] as const);

  await create(
    {
      name: "Upper Quarterfinal · Match 1",
      participantIds: [],
      previousMatches: [winnerOf(upperRound2[0] ?? ""), winnerOf(upperRound2[1] ?? "")],
      status: "finished",
    },
    400,
  );

  const upperQuarters = await createRound("Upper Quarterfinal", winners(upperRound2));
  const upperSemis = await createRound("Upper Semifinal", winners(upperQuarters));
  const [upperFinal = ""] = await createRound("Upper Final", winners(upperSemis));

  const lowerRound1 = await createRound(
    "Lower Round 1",
    upperRound1.map(
      (feeder, index) => [loserOf(feeder), loserOf(upperRound2.at(-1 - index) ?? "")] as const,
    ),
  );

  const lowerRound2 = await createRound("Lower Round 2", winners(lowerRound1));

  const lowerRound3 = await createRound(
    "Lower Round 3",
    lowerRound2.map(
      (feeder, index) => [winnerOf(feeder), loserOf(upperQuarters.at(-1 - index) ?? "")] as const,
    ),
  );

  const lowerRound4 = await createRound("Lower Round 4", winners(lowerRound3));

  const lowerQuarters = await createRound(
    "Lower Quarterfinal",
    lowerRound4.map(
      (feeder, index) => [winnerOf(feeder), loserOf(upperSemis.at(-1 - index) ?? "")] as const,
    ),
  );

  const [lowerSemi = ""] = await createRound("Lower Semifinal", winners(lowerQuarters));

  const [lowerFinal = ""] = await createRound("Lower Final", [
    [winnerOf(lowerSemi), loserOf(upperFinal)],
  ]);

  const grandFinal = await create({
    name: "Grand Final",
    participantIds: [],
    previousMatches: [winnerOf(upperFinal), winnerOf(lowerFinal)],
  });

  await create(
    {
      name: "Reused winner",
      participantIds: [],
      previousMatches: [winnerOf(upperFinal)],
    },
    400,
  );

  const stageResponse = await request("GET", `/tournaments/${stage.id}`);
  const { matches } = stageResponse.json(stageBody).tournament;
  const byId = new Map(matches.map((match) => [match.id, match]));

  assert.equal(matches.length, 46, "the 24-team double elimination has 46 matches");
  assert.equal(matches.filter((match) => match.previousMatches.length === 0).length, 8);

  const bye = byId.get(upperRound2[0] ?? "");
  assert.ok(bye, "the first upper round 2 match is listed");
  assert.deepEqual(bye.sides, [seeds[0], null], "the bye team holds the first side");
  assert.deepEqual(bye.previousMatches, [
    { previousMatch: upperRound1[0], slot: 1, type: "winner" },
  ]);
  assert.equal(bye.numberOfGames, 5);
  assert.equal(bye.status, "not_started");

  const final = byId.get(grandFinal);
  assert.ok(final, "the grand final is listed");
  assert.equal(final.numberOfGames, null, "an unknown best-of stays unknown");
  assert.deepEqual(final.previousMatches, [
    { previousMatch: upperFinal, slot: 0, type: "winner" },
    { previousMatch: lowerFinal, slot: 1, type: "winner" },
  ]);

  const crossZone = byId.get(lowerRound3[0] ?? "");
  assert.deepEqual(
    crossZone?.previousMatches.map(({ type, slot }) => [slot, type]),
    [
      [0, "winner"],
      [1, "loser"],
    ],
  );

  const setBracket = async (matchId: string, body: Payload, status = 200) =>
    await request("PUT", `/tournaments/matches/${matchId}/bracket`, body, staffCookie, status);

  await setBracket(
    upperRound1[0] ?? "",
    {
      participantIds: [seeds[8], seeds[9]],
      previousMatches: [winnerOf(grandFinal)],
    },
    400,
  );
  await setBracket(competition.matchId, { participantIds: [], previousMatches: [] }, 400);

  await request(
    "PATCH",
    `/tournaments/matches/${upperQuarters[0]}`,
    { status: "finished" },
    staffCookie,
    400,
  );

  await request(
    "PATCH",
    `/tournaments/matches/${upperRound1[0]}`,
    {
      results: [
        { participantId: seeds[8], score: 3 },
        { participantId: seeds[9], score: 1 },
      ],
      status: "finished",
    },
    staffCookie,
  );

  const filled = await setBracket(upperRound2[0] ?? "", {
    participantIds: [seeds[0], seeds[8]],
    previousMatches: [winnerOf(upperRound1[0] ?? "", 1)],
  });

  const filledMatch = filled.json(z.object({ match: z.looseObject({ id: z.string() }) })).match;
  assert.equal(filledMatch.id, upperRound2[0]);

  const lowerFill = await setBracket(lowerRound1[0] ?? "", {
    participantIds: [seeds[9]],
    previousMatches: [loserOf(upperRound1[0] ?? "", 0), loserOf(upperRound2.at(-1) ?? "", 1)],
  });

  assert.equal(lowerFill.statusCode, 200);

  const refreshedResponse = await request("GET", `/tournaments/${stage.id}`);
  const refreshed = refreshedResponse.json(stageBody).tournament;
  const refreshedById = new Map(refreshed.matches.map((match) => [match.id, match]));
  assert.deepEqual(refreshedById.get(upperRound2[0] ?? "")?.sides, [seeds[0], seeds[8]]);
  assert.deepEqual(refreshedById.get(lowerRound1[0] ?? "")?.sides, [seeds[9], null]);
};
