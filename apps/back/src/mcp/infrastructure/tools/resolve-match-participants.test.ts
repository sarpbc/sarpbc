import { describe, expect, it } from "vitest";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { Player } from "../../../roster/domain/player";
import { Team } from "../../../roster/domain/team";
import { Tournament } from "../../../tournament/domain/tournament";
import { TournamentParticipant } from "../../../tournament/domain/tournament-participant";
import type { IdOrSlugLookup } from "./find-by-id-or-slug";
import { resolveMatchParticipantIds } from "./resolve-match-participants";

const KC_ID = "11111111-1111-4111-8111-111111111111";
const M8_ID = "22222222-2222-4222-8222-222222222222";
const OUT_ID = "33333333-3333-4333-8333-333333333333";

const team = (id: string, slug: string, name: string) =>
  Object.assign(new Team(), { id, name, slug });

const participant = (id: string, club: Team) =>
  Object.assign(new TournamentParticipant(), { id, team: club });

const tournament = () => {
  const kc = team(KC_ID, "karmine-corp", "Karmine Corp");
  const m8 = team(M8_ID, "gentle-mates", "Gentle Mates");
  const outsider = team(OUT_ID, "outsider", "Outsider");

  const cup = Object.assign(new Tournament(), {
    id: "cup",
    name: "Coupe",
    participants: [participant("p-kc", kc), participant("p-m8", m8)],
  });

  const lookup: IdOrSlugLookup<Team> = {
    findById: async (id) => [kc, m8, outsider].find((entry) => entry.id === id) ?? null,
    findBySlug: async (slug) => [kc, m8, outsider].find((entry) => entry.slug === slug) ?? null,
  };

  return { cup, kc, lookup, m8 };
};

const noPlayers: IdOrSlugLookup<Player> = {
  findById: async () => null,
  findBySlug: async () => null,
};

describe(resolveMatchParticipantIds, () => {
  it("keeps tournament participant ids", async () => {
    const { cup, lookup } = tournament();

    const resolved = await resolveMatchParticipantIds(
      cup,
      { participantIds: ["p-kc", "p-m8"] },
      { players: noPlayers, teams: lookup },
    );

    expect(resolved.map((entry) => entry?.id ?? null)).toStrictEqual(["p-kc", "p-m8"]);
  });

  it("resolves team slugs and ids", async () => {
    const { cup, kc, lookup } = tournament();

    const resolved = await resolveMatchParticipantIds(
      cup,
      { teams: [kc.id, "gentle-mates"] },
      { players: noPlayers, teams: lookup },
    );

    expect(resolved.map((entry) => entry?.id ?? null)).toStrictEqual(["p-kc", "p-m8"]);
  });

  it("refuses a participant named twice instead of dropping a side", async () => {
    const { cup, kc, lookup } = tournament();
    const lookups = { players: noPlayers, teams: lookup };

    await expect(
      resolveMatchParticipantIds(cup, { participantIds: ["p-kc", "p-kc"] }, lookups),
    ).rejects.toThrow(/named twice/u);
    await expect(
      resolveMatchParticipantIds(cup, { participantIds: ["p-kc"], teams: [kc.id] }, lookups),
    ).rejects.toThrow(/named twice/u);
  });

  it("rejects an unknown participant, a missing team, and a team that is not registered", async () => {
    const { cup, lookup } = tournament();
    await expect(
      resolveMatchParticipantIds(
        cup,
        { participantIds: ["missing", "p-kc"] },
        { players: noPlayers, teams: lookup },
      ),
    ).rejects.toThrow(InvalidInputError);
    await expect(
      resolveMatchParticipantIds(
        cup,
        { teams: ["missing-slug", "karmine-corp"] },
        { players: noPlayers, teams: lookup },
      ),
    ).rejects.toThrow(NotFoundError);
    await expect(
      resolveMatchParticipantIds(
        cup,
        { teams: ["outsider", "karmine-corp"] },
        { players: noPlayers, teams: lookup },
      ),
    ).rejects.toThrow('Team "Outsider" (outsider) is not registered in "Coupe"');
  });

  it("tells the caller when a participant id was passed as a team", async () => {
    const { cup, lookup } = tournament();
    await expect(
      resolveMatchParticipantIds(
        cup,
        { teams: ["p-kc", "gentle-mates"] },
        { players: noPlayers, teams: lookup },
      ),
    ).rejects.toThrow(/participant id for Karmine Corp\. Pass it in participantIds/u);
  });

  it("keeps empty sides, a lone side and no side at all", async () => {
    const { cup, lookup } = tournament();
    const lookups = { players: noPlayers, teams: lookup };

    await expect(resolveMatchParticipantIds(cup, {}, lookups)).resolves.toStrictEqual([]);

    const lone = await resolveMatchParticipantIds(cup, { teams: ["karmine-corp"] }, lookups);

    expect(lone.map((entry) => entry?.id ?? null)).toStrictEqual(["p-kc"]);

    const second = await resolveMatchParticipantIds(
      cup,
      { participantIds: [null], teams: ["gentle-mates"] },
      lookups,
    );

    expect(second.map((entry) => entry?.id ?? null)).toStrictEqual([null, "p-m8"]);
  });

  it("refuses more than two sides", async () => {
    const { cup, lookup } = tournament();
    await expect(
      resolveMatchParticipantIds(
        cup,
        { participantIds: [null, null], teams: ["karmine-corp"] },
        { players: noPlayers, teams: lookup },
      ),
    ).rejects.toThrow(/at most two participants/u);
  });

  it("resolves the 1v1 participants of players without creating a team", async () => {
    const zen = Object.assign(new Player(), { id: "zen-id", name: "Zen", slug: "zen" });
    const vatira = Object.assign(new Player(), { id: "vatira-id", name: "Vatira", slug: "vatira" });

    const knockout = Object.assign(new Tournament(), {
      format: "1v1",
      id: "knockout",
      name: "Fake Knockout",
      participants: [
        Object.assign(new TournamentParticipant(), { id: "p-zen", players: [zen], team: null }),
        Object.assign(new TournamentParticipant(), {
          id: "p-vatira",
          players: [vatira],
          team: null,
        }),
      ],
    });

    const players: IdOrSlugLookup<Player> = {
      findById: async (id) => [zen, vatira].find((player) => player.id === id) ?? null,
      findBySlug: async (slug) => [zen, vatira].find((player) => player.slug === slug) ?? null,
    };

    const resolved = await resolveMatchParticipantIds(
      knockout,
      { players: ["zen", "vatira"] },
      { players, teams: tournament().lookup },
    );

    expect(resolved.map((entry) => entry?.id ?? null)).toStrictEqual(["p-zen", "p-vatira"]);
    await expect(
      resolveMatchParticipantIds(
        knockout,
        { players: ["p-zen", "vatira"] },
        { players, teams: tournament().lookup },
      ),
    ).rejects.toThrow(/participant id for Zen/u);
  });
});
