import assert from "node:assert/strict";
import { z } from "zod";
import type { Request } from "./support.mts";

const tournamentAward = z.object({
  awardType: z.string(),
  id: z.string(),
  participant: z.object({ id: z.string() }),
  player: z.object({ id: z.string() }),
  sourceUrl: z.string().nullable(),
});

const awardBody = z.object({ award: tournamentAward });
const awardsBody = z.object({ awards: z.array(tournamentAward) });

const profileBody = z.object({
  awards: z.array(z.object({ id: z.string(), tournament: z.object({ id: z.string() }) })),
});

export interface PlayerAwardsContext {
  request: Request;
  staffCookie: string;
  memberCookie: string;
  competition: { tournamentId: string; participantId: string; playerId: string };
  outsiderPlayerId: string;
}

export const verifyPlayerAwards = async ({
  request,
  staffCookie,
  memberCookie,
  competition,
  outsiderPlayerId,
}: PlayerAwardsContext) => {
  const { tournamentId, participantId, playerId } = competition;
  const url = `/tournaments/${tournamentId}/awards`;
  const input = { awardType: "mvp", participantId, playerId };
  await request("POST", url, input, memberCookie, 403);
  await request("POST", url, { ...input, playerId: outsiderPlayerId }, staffCookie, 400);

  const sourceUrl = "https://rlesports.com/news/mvp";
  const response = await request("POST", url, { ...input, sourceUrl }, staffCookie, 201);
  const { award } = response.json(awardBody);

  assert.equal(award.player.id, playerId);
  assert.equal(award.participant.id, participantId);
  assert.equal(award.sourceUrl, sourceUrl);

  const sourceUrlOf = `/tournaments/awards/${award.id}/source`;
  await request("PUT", sourceUrlOf, { sourceUrl: "https://blast.tv/rl" }, staffCookie, 400);
  await request("PUT", sourceUrlOf, { sourceUrl: null }, memberCookie, 403);
  const cleared = await request("PUT", sourceUrlOf, { sourceUrl: null }, staffCookie, 200);
  assert.equal(cleared.json(awardBody).award.sourceUrl, null);
  await request("POST", url, input, staffCookie, 409);
  await request("POST", url, { ...input, awardType: "season_mvp" }, staffCookie, 400);

  const response2 = await request(
    "POST",
    url,
    { ...input, awardType: "grand_finals_mvp" },
    staffCookie,
    201,
  );

  const grandFinals = response2.json(awardBody).award;

  await request("POST", url, { ...input, awardType: "grand_finals_mvp" }, staffCookie, 409);
  const response3 = await request("GET", url);
  const tournamentAwards = response3.json(awardsBody).awards;
  assert.deepEqual(
    tournamentAwards.map((a) => [a.id, a.awardType]),
    [
      [award.id, "mvp"],
      [grandFinals.id, "grand_finals_mvp"],
    ],
  );
  await request("DELETE", `${url}/${grandFinals.id}`, undefined, staffCookie, 204);

  const response4 = await request("GET", `/player/${playerId}/awards`);
  const profileAwards = response4.json(profileBody).awards;

  assert.ok(profileAwards.some((a) => a.id === award.id && a.tournament.id === tournamentId));
  await request("DELETE", `${url}/${award.id}`, undefined, memberCookie, 403);
  await request("DELETE", `${url}/${award.id}`, undefined, staffCookie, 204);
  const response5 = await request("GET", url);
  assert.deepEqual(response5.json(awardsBody).awards, []);
  const response6 = await request("GET", `/player/${playerId}/awards`);
  assert.deepEqual(response6.json(profileBody).awards, []);
  await request("DELETE", `${url}/${award.id}`, undefined, staffCookie, 404);
};
