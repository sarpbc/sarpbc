import { beforeEach, describe, expect, it } from "vitest";
import { present } from "../../../test/doubles";
import { ConflictError } from "../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../common/domain/errors/not-found-error";
import { Tournament } from "../domain/tournament";
import { TournamentParticipant } from "../domain/tournament-participant";
import { TournamentEvent } from "../domain/tournament-event";
import type { ContractRole } from "@sarpbc/types";
import { Player } from "../../roster/domain/player";
import { Team } from "../../roster/domain/team";
import { CompetitionAfterCommit } from "./after-commit";
import { ManualTournamentService } from "./manual-tournament.service";
import type { UpdateTournamentInput } from "./inputs";
import {
  memoryEventWriter,
  memoryMatchWriter,
  memoryTournamentWriter,
  recordingCache,
  recordingDiagnostics,
  recordingEvents,
  transactionOver,
} from "./ports.test-utils";
import { tournamentQueries } from "../../../test/competition-doubles";

const member = (id: string, contractRole: ContractRole | null, role: string | null = null) =>
  Object.assign(new Player(), {
    contractRole,
    id,
    role,
    team: Object.assign(new Team(), { id: "vitality" }),
  });

const solo = (id: string, playerId: string) =>
  Object.assign(new TournamentParticipant(), {
    id,
    players: [Object.assign(new Player(), { id: playerId })],
    team: null,
  });

const OFFICIAL_RULES = "https://www.rocketleague.com/en/news/rlcs-official-rules";

const unreferenced = {
  matchParticipant: false,
  matchWinner: false,
  results: false,
  tournamentWinner: false,
};

describe(ManualTournamentService, () => {
  let writer = memoryTournamentWriter();
  let eventStore = memoryEventWriter();
  let matchWriter = memoryMatchWriter();
  let cache = recordingCache();
  let diagnostics = recordingDiagnostics();
  let events: string[] = [];
  let stored = eventStore.events;
  let service: ManualTournamentService;
  let tournament: Tournament;

  beforeEach(() => {
    writer = memoryTournamentWriter();
    eventStore = memoryEventWriter();
    matchWriter = memoryMatchWriter();
    cache = recordingCache();
    diagnostics = recordingDiagnostics();
    events = [];
    stored = eventStore.events;

    const eventPort = {
      ...eventStore,
      stages: async (eventId: string) =>
        tournament.event.id === eventId
          ? [{ id: tournament.id, name: tournament.name, source: tournament.source }]
          : [],
    };

    const trackedCache = {
      ...cache,
      invalidateTournament: async (id: string) => {
        await cache.invalidateTournament(id);
        events.push("invalidate");
      },
    };

    const scoped = transactionOver({
      events: eventPort,
      matches: matchWriter,
      tournaments: writer,
    });

    service = new ManualTournamentService(
      tournamentQueries({ findById: async (id: string) => writer.tournaments.get(id) ?? null }),
      {
        run: async (work) => {
          const result = await scoped.run(work);

          events.push("commit");

          return result;
        },
      },
      new CompetitionAfterCommit(trackedCache, recordingEvents(), diagnostics),
    );

    const event = Object.assign(new TournamentEvent(), {
      id: "event",
      name: "EWC",
      slug: "ewc-2026",
    });

    stored.set(event.id, event);
    tournament = Object.assign(new Tournament(), {
      event: { id: "event", name: "EWC", slug: "ewc-2026" },
      id: "ewc",
      imageUrl: "https://cdn.example/old.png",
      name: "Group A",
      pandascoreId: 123,
      slug: "group-a",
      source: "pandascore",
    });
    writer.tournaments.set(tournament.id, tournament);
  });

  it("snapshots the active players of a team joining a manual tournament", async () => {
    tournament.source = "manual";
    writer.playersByTeam.set("vitality", [
      member("diaz", "active"),
      member("legacy", null),
      member("sub", "benched"),
      member("coach", "coach"),
      member("ps-coach", null, "Coach"),
    ]);
    await service.update("ewc", { teamIds: ["vitality"] });
    expect(writer.savedParticipants).toStrictEqual([
      expect.objectContaining({ playerIds: ["diaz", "legacy"], teamId: "vitality" }),
    ]);
  });

  it("keeps the roster of a team that is already participating", async () => {
    tournament.source = "manual";
    const team = Object.assign(new Team(), { id: "vitality" });
    writer.playersByTeam.set("vitality", [member("diaz", "active")]);
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), { id: "p", team }),
    ]);
    await service.update("ewc", { teamIds: ["vitality"] });
    expect(writer.savedParticipants).toStrictEqual([]);
  });

  it("replaces the roster of listed participants only", async () => {
    tournament.source = "manual";
    const team = Object.assign(new Team(), { id: "ikkaku" });
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), { id: "p", team }),
    ]);
    await service.update("ewc", {
      rosters: [{ playerIds: ["exotiik", "rezears", "yujin"], teamId: "ikkaku" }],
    });
    expect(writer.savedParticipants).toStrictEqual([
      {
        id: "p",
        playerIds: ["exotiik", "rezears", "yujin"],
        rosterSourceUrl: null,
        teamId: "ikkaku",
        tournamentId: "ewc",
      },
    ]);
  });

  it("sets, keeps and refuses a roster source", async () => {
    tournament.source = "manual";
    const team = Object.assign(new Team(), { id: "ikkaku" });
    const rules = "https://esportsworldcup.com/en/rules";
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), { id: "p", rosterSourceUrl: rules, team }),
    ]);
    await service.update("ewc", { rosters: [{ playerIds: ["yujin"], teamId: "ikkaku" }] });
    expect(writer.savedParticipants.at(-1)).toMatchObject({ rosterSourceUrl: rules });
    await service.update("ewc", {
      rosters: [{ playerIds: ["yujin"], sourceUrl: null, teamId: "ikkaku" }],
    });
    expect(writer.savedParticipants.at(-1)).toMatchObject({ rosterSourceUrl: null });
    await expect(
      service.update("ewc", {
        rosters: [{ playerIds: ["yujin"], sourceUrl: "https://blast.tv/rl", teamId: "ikkaku" }],
      }),
    ).rejects.toThrow(/BLAST/u);
  });

  it("rejects a roster for a team that is not participating", async () => {
    tournament.source = "manual";
    await expect(
      service.update("ewc", { rosters: [{ playerIds: [], teamId: "ikkaku" }] }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(writer.savedTournaments).toStrictEqual([]);
  });

  it("rejects a roster with unknown players", async () => {
    tournament.source = "manual";
    writer.unknownPlayerIds.add("ghost");
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), {
        id: "p",
        team: Object.assign(new Team(), { id: "ikkaku" }),
      }),
    ]);
    await expect(
      service.update("ewc", { rosters: [{ playerIds: ["ghost"], teamId: "ikkaku" }] }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(writer.savedParticipants).toStrictEqual([]);
  });

  it("edits artwork and invalidates only after commit", async () => {
    const result = await service.update("ewc", { imageUrl: " https://cdn.example/ewc.png " });
    expect(result).toMatchObject({
      imageUrl: "https://cdn.example/ewc.png",
      name: "Group A",
      pandascoreId: 123,
      source: "pandascore",
    });
    expect(events).toStrictEqual(["commit", "invalidate"]);
  });

  it.each([null, ""])("clears synced artwork with %p", async (imageUrl) => {
    const updateResult = await service.update("ewc", { imageUrl });
    expect(updateResult.imageUrl).toBeNull();
  });

  it.each<UpdateTournamentInput>([
    { slug: "changed" },
    { teamIds: ["vitality"] },
    { playerParticipants: [["diaz", "legacy"]] },
    { eventId: "cdf" },
    { format: "1v1" },
    { hasBracket: true },
  ])("refuses a structural PandaScore correction without a source %p", async (patch) => {
    await expect(service.update("ewc", { ...patch, imageUrl: null })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    expect(writer.savedTournaments).toStrictEqual([]);
    expect(cache.invalidated).toStrictEqual([]);
  });

  it("marks a synced end date as corrected until staff clear it", async () => {
    const corrected = await service.update("ewc", {
      endAt: "2025-03-02T20:00:00Z",
      sourceUrl: OFFICIAL_RULES,
    });

    expect(corrected).toMatchObject({
      endAt: new Date("2025-03-02T20:00:00Z"),
      staffFields: ["endAt"],
    });
    const cleared = await service.update("ewc", { endAt: null });
    expect(cleared).toMatchObject({ endAt: null, staffFields: [] });
  });

  it("corrects PandaScore values with a source and marks them for the sync to keep", async () => {
    tournament.tier = "s";
    await expect(service.update("ewc", { name: "Renamed" })).rejects.toThrow("needs a sourceUrl");
    expect(writer.savedTournaments).toStrictEqual([]);

    const corrected = await service.update("ewc", {
      beginAt: "2025-02-01T12:00:00Z",
      name: "Renamed",
      sourceUrl: OFFICIAL_RULES,
      tier: "s",
    });

    expect(corrected).toMatchObject({
      name: "Renamed",
      sourceUrl: OFFICIAL_RULES,
      staffFields: ["beginAt", "name"],
    });

    await service.update("ewc", { name: "Renamed again" });
    expect(writer.tournaments.get("ewc")?.name).toBe("Renamed again");
  });

  it("refuses a BLAST.tv source for a correction", async () => {
    await expect(
      service.update("ewc", { name: "Renamed", sourceUrl: "https://blast.tv/rl/news" }),
    ).rejects.toBeInstanceOf(InvalidInputError);
  });

  it("corrects the event, format, participants and bracket of a PandaScore stage", async () => {
    stored.set(
      "cdf",
      Object.assign(new TournamentEvent(), { id: "cdf", name: "CDF", slug: "cdf-2026" }),
    );
    await expect(service.update("ewc", { hasBracket: true })).rejects.toThrow("needs a sourceUrl");
    expect(writer.savedTournaments).toStrictEqual([]);

    const corrected = await service.update("ewc", {
      eventId: "cdf",
      format: "2v2",
      hasBracket: true,
      sourceUrl: OFFICIAL_RULES,
      teamIds: ["vitality"],
    });

    expect(corrected).toMatchObject({
      event: { id: "cdf" },
      format: "2v2",
      hasBracket: true,
      staffFields: ["event", "format", "hasBracket", "participants"],
    });
    expect(writer.savedParticipants).toStrictEqual([
      expect.objectContaining({ teamId: "vitality", tournamentId: "ewc" }),
    ]);
  });

  it("gives a staff roster of a PandaScore stage the correction source", async () => {
    const team = Object.assign(new Team(), { id: "ikkaku" });
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), { id: "p", team }),
    ]);
    await expect(
      service.update("ewc", { rosters: [{ playerIds: ["yujin"], teamId: "ikkaku" }] }),
    ).rejects.toThrow("needs a sourceUrl");
    await service.update("ewc", {
      rosters: [{ playerIds: ["yujin"], teamId: "ikkaku" }],
      sourceUrl: OFFICIAL_RULES,
    });
    expect(writer.savedParticipants.at(-1)).toMatchObject({
      playerIds: ["yujin"],
      rosterSourceUrl: OFFICIAL_RULES,
    });
  });

  it("sets a manual winner, refuses an outsider and clears it", async () => {
    tournament.source = "manual";
    tournament.pandascoreId = null;

    const vitality = Object.assign(new TournamentParticipant(), {
      id: "59f3dff8-81cc-4aed-b3af-10df7ae21d69",
      team: Object.assign(new Team(), { id: "vitality", name: "Renault Vitality" }),
    });

    writer.participantsByTournament.set("ewc", [vitality]);

    await expect(service.setWinner("ewc", "outsider")).rejects.toBeInstanceOf(InvalidInputError);
    expect(writer.savedTournaments).toStrictEqual([]);

    const won = await service.setWinner("ewc", vitality.id, OFFICIAL_RULES);

    expect(won).toMatchObject({
      sourceUrl: OFFICIAL_RULES,
      staffFields: ["winner"],
      winner: { id: vitality.id },
    });

    const cleared = await service.setWinner("ewc", null);

    expect(cleared).toMatchObject({ staffFields: [], winner: null });
  });

  it("keeps a PandaScore winner only when the correction has a source", async () => {
    const vitality = Object.assign(new TournamentParticipant(), { id: "vitality" });
    writer.participantsByTournament.set("ewc", [vitality]);

    await expect(service.setWinner("ewc", vitality.id)).rejects.toThrow("needs a sourceUrl");
    expect(writer.savedTournaments).toStrictEqual([]);

    const won = await service.setWinner("ewc", vitality.id, OFFICIAL_RULES);

    expect(won).toMatchObject({
      sourceUrl: OFFICIAL_RULES,
      staffFields: ["winner"],
      winner: { id: "vitality" },
    });

    const cleared = await service.setWinner("ewc", null);

    expect(cleared).toMatchObject({ staffFields: [], winner: null });
  });

  it("enables the bracket of a manual stage", async () => {
    tournament.source = "manual";
    await expect(service.update("ewc", { hasBracket: true })).resolves.toMatchObject({
      hasBracket: true,
    });
  });

  it("keeps the bracket of a manual stage while its matches are linked", async () => {
    tournament.source = "manual";
    tournament.hasBracket = true;
    matchWriter.bracketsByTournament.set("ewc", {
      hasBracket: true,
      matches: [{ id: "final", previousMatches: [{ previousMatchId: "semi", type: "winner" }] }],
    });
    await expect(service.update("ewc", { hasBracket: false })).rejects.toThrow(/bracket links/u);
    matchWriter.bracketsByTournament.set("ewc", {
      hasBracket: true,
      matches: [{ id: "final", previousMatches: [] }],
    });
    await expect(service.update("ewc", { hasBracket: false })).resolves.toMatchObject({
      hasBracket: false,
    });
  });

  const ownEvent = () => {
    tournament.source = "manual";
    present(stored.get("event")).name = tournament.name;
  };

  it("allows manual details and artwork together and renames the event", async () => {
    ownEvent();
    await expect(
      service.update("ewc", { imageUrl: null, name: "Community Cup" }),
    ).resolves.toMatchObject({
      event: { name: "Community Cup", slug: "ewc-2026" },
      imageUrl: null,
      name: "Community Cup",
      slug: "group-a",
    });
  });

  it("creates a single-stage event with a generated, deduplicated slug", async () => {
    stored.set(
      "taken",
      Object.assign(new TournamentEvent(), { id: "taken", slug: "community-cup" }),
    );
    const created = await service.create({ name: "Community Cup" });
    expect(created).toMatchObject({
      event: { name: "Community Cup", slug: "community-cup-2" },
      slug: "community-cup",
      source: "manual",
    });
    expect(stored.get(created.event.id)).toMatchObject({ slug: "community-cup-2" });
  });

  it("uses an explicit staff slug for the event and rejects one that is taken", async () => {
    await expect(service.create({ name: "Cup", slug: "My Cup" })).resolves.toMatchObject({
      event: { slug: "my-cup" },
    });
    await expect(service.create({ name: "Other", slug: "ewc-2026" })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it("edits the event slug of a manual tournament", async () => {
    ownEvent();
    stored.set("other", Object.assign(new TournamentEvent(), { id: "other", slug: "taken" }));
    await expect(service.update("ewc", { slug: "ewc-renamed" })).resolves.toMatchObject({
      event: { slug: "ewc-renamed" },
    });
    await expect(service.update("ewc", { slug: "ewc-renamed" })).resolves.toMatchObject({
      event: { slug: "ewc-renamed" },
    });
    await expect(service.update("ewc", { slug: "taken" })).rejects.toBeInstanceOf(ConflictError);
  });

  it.each(["???", "0b6f2d3e-6c1a-4b8e-9a51-2f7c3d4e5a6b"])(
    "rejects the unusable event slug %p",
    async (slug) => {
      ownEvent();
      await expect(service.update("ewc", { slug })).rejects.toBeInstanceOf(InvalidInputError);
    },
  );

  it("leaves a shared event alone when one of its stages changes", async () => {
    tournament.source = "manual";
    await expect(
      service.update("ewc", { name: "Finals", slug: "ewc-2026" }),
    ).resolves.toMatchObject({
      event: { name: "EWC", slug: "ewc-2026" },
      name: "Finals",
    });
    await expect(service.update("ewc", { slug: "finals" })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    expect(stored.get("event")).toMatchObject({ name: "EWC", slug: "ewc-2026" });
  });

  it("moves a manual tournament into another event under a slug free there", async () => {
    tournament.source = "manual";
    stored.set(
      "cdf",
      Object.assign(new TournamentEvent(), { id: "cdf", name: "CDF", slug: "cdf-2026" }),
    );
    eventStore.takenStageSlugs.add("cdf:group-a");
    await expect(service.update("ewc", { eventId: "cdf" })).resolves.toMatchObject({
      event: { id: "cdf", name: "CDF", slug: "cdf-2026" },
      slug: "group-a-2",
    });
    expect(stored.get("event")).toMatchObject({ name: "EWC", slug: "ewc-2026" });
    await expect(service.update("ewc", { eventId: "event", slug: "x" })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    await expect(service.update("ewc", { eventId: "missing" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("creates a tournament as a stage of an existing event", async () => {
    await expect(service.create({ eventId: "event", name: "Finals" })).resolves.toMatchObject({
      event: { id: "event", name: "EWC", slug: "ewc-2026" },
      slug: "finals",
    });
    expect([...stored.keys()]).toStrictEqual(["event"]);
    await expect(
      service.create({ eventId: "event", name: "Finals", slug: "finals" }),
    ).rejects.toBeInstanceOf(InvalidInputError);
  });

  it("preserves committed success when optional invalidation fails", async () => {
    cache.failWith(new Error("Redis down"));
    const updateResult2 = await service.update("ewc", { imageUrl: null });
    expect(updateResult2.imageUrl).toBeNull();
    expect(diagnostics.errors).toStrictEqual([
      { cause: new Error("Redis down"), message: "Tournament cache invalidation failed" },
    ]);
  });

  it("keeps a participant that matches still reference", async () => {
    tournament.source = "manual";
    const team = Object.assign(new Team(), { id: "old" });
    writer.participantsByTournament.set("ewc", [
      Object.assign(new TournamentParticipant(), { id: "p", team }),
    ]);
    writer.referencesByParticipant.set("ewc:p", { ...unreferenced, matchParticipant: true });

    await expect(service.update("ewc", { teamIds: [] })).rejects.toBeInstanceOf(InvalidInputError);
    expect(writer.removedParticipantIds).toStrictEqual([]);
  });

  it("rejects reversed dates", async () => {
    tournament.source = "manual";
    await expect(
      service.update("ewc", { beginAt: "2026-10-20", endAt: "2026-10-19" }),
    ).rejects.toBeInstanceOf(InvalidInputError);
  });

  it.each([
    { endAt: "2026-11-16", expected: "2026-11-16T22:59:59.999Z" },
    { endAt: "2026-07-14", expected: "2026-07-14T21:59:59.999Z" },
    { endAt: "2026-11-16T20:30:00+01:00", expected: "2026-11-16T19:30:00.000Z" },
  ])("ends a stage dated $endAt at $expected", async ({ endAt, expected }) => {
    tournament.source = "manual";
    const updated = await service.update("ewc", { endAt });
    expect(updated.endAt?.toISOString()).toBe(expected);
  });

  describe("player participants", () => {
    it("creates a 1v1 tournament whose participants are existing players, without a team", async () => {
      const created = await service.create({
        format: "1v1",
        name: "Fake Knockout",
        playerParticipants: [["zen"], ["vatira"]],
      });

      expect(created.format).toBe("1v1");
      expect(writer.savedParticipants).toStrictEqual([
        expect.objectContaining({ playerIds: ["zen"], teamId: null }),
        expect.objectContaining({ playerIds: ["vatira"], teamId: null }),
      ]);
    });

    it("creates a 2v2 tournament with a free duo and an official team", async () => {
      await service.create({
        format: "2v2",
        name: "Fake Duo Cup",
        playerParticipants: [["zen", "vatira"]],
        teamIds: ["vitality"],
      });
      expect(writer.savedParticipants).toStrictEqual([
        expect.objectContaining({ teamId: "vitality" }),
        expect.objectContaining({ playerIds: ["zen", "vatira"], teamId: null }),
      ]);
    });

    it("defaults to a 3v3 team tournament", async () => {
      const createResult = await service.create({ name: "Team Cup" });
      expect(createResult.format).toBe("3v3");
      await expect(
        service.create({ name: "Team Cup", playerParticipants: [["zen"]] }),
      ).rejects.toBeInstanceOf(InvalidInputError);
    });

    it("rejects a team in a 1v1 tournament and an unknown player", async () => {
      await expect(
        service.create({ format: "1v1", name: "Knockout", teamIds: ["vitality"] }),
      ).rejects.toBeInstanceOf(InvalidInputError);
      writer.unknownPlayerIds.add("ghost");
      await expect(
        service.create({ format: "1v1", name: "Knockout", playerParticipants: [["ghost"]] }),
      ).rejects.toBeInstanceOf(InvalidInputError);
      expect(writer.savedParticipants).toStrictEqual([]);
    });

    it("replaces the players of a 1v1 tournament and keeps those still listed", async () => {
      tournament = Object.assign(tournament, { format: "1v1", source: "manual" });
      ownEvent();
      writer.participantsByTournament.set("ewc", [solo("p-zen", "zen"), solo("p-atow", "atow")]);
      await service.update("ewc", { playerParticipants: [["zen"], ["vatira"]] });
      expect(writer.removedParticipantIds).toStrictEqual(["p-atow"]);
      expect(writer.savedParticipants).toStrictEqual([
        expect.objectContaining({ playerIds: ["vatira"], teamId: null }),
      ]);
    });

    it("refuses a format change the current participants do not fit", async () => {
      tournament = Object.assign(tournament, { format: "1v1", source: "manual" });
      ownEvent();
      writer.participantsByTournament.set("ewc", [solo("p-zen", "zen")]);
      await expect(service.update("ewc", { format: "3v3" })).rejects.toBeInstanceOf(
        InvalidInputError,
      );
      await expect(service.update("ewc", { format: "2v2" })).rejects.toBeInstanceOf(
        InvalidInputError,
      );
    });
  });
});
