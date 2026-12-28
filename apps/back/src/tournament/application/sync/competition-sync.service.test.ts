import { beforeEach, describe, expect, it } from "vitest";
import { present } from "../../../../test/doubles";
import { CompetitionAfterCommit } from "../after-commit";
import { CompetitionSyncService } from "./competition-sync.service";
import type { TournamentImport } from "./sync-applied";
import { League } from "../../domain/league";
import type { Match } from "../../domain/match";
import { Tournament } from "../../domain/tournament";
import { TournamentParticipant } from "../../domain/tournament-participant";
import type { ParticipantSnapshot } from "../../domain/tournament-participant";
import { matchDecided } from "../../domain/match-decided";
import { TournamentEvent, toEventRef } from "../../domain/tournament-event";
import { Player } from "../../../roster/domain/player";
import { Team } from "../../../roster/domain/team";
import type { ManualCandidate } from "../../domain/manual-counterpart";
import type { CompetitionTransaction, CompetitionWriteScope, EventWriter } from "../ports";
import type {
  CompetitionIncident,
  ProviderDeletion,
  UpsertSerieCommand,
  UpsertTournamentCommand,
} from "../feed";
import {
  competitionScope,
  deletionWriter,
  linkProposals,
  mergeWriter,
  matchWriter as matchWriterDouble,
  rosterIdentityWriter,
  tournamentWriter as tournamentWriterDouble,
} from "../../../../test/competition-doubles";
import { recordingDiagnostics, recordingEvents } from "../ports.test-utils";
import type { MatchTiming } from "../../domain/tournament-end";

const copy = <T extends object>(type: new () => T, value: T) => Object.assign(new type(), value);

const importedStage = async (pending: Promise<TournamentImport>) => {
  const outcome = await pending;

  if (outcome.kind !== "imported") {
    throw new Error("The PandaScore tournament was left for staff review instead of imported.");
  }

  return outcome.tournament;
};

const memoryStore = () => {
  const tournaments = new Map<string, Tournament>();
  const events = new Map<string, TournamentEvent>();
  const leagues = new Map<number, League>();
  const timings = new Map<string, MatchTiming[]>();
  const all = () => [...tournaments.values()];
  const tournamentParticipants: TournamentParticipant[] = [];
  const matchParticipants: TournamentParticipant[] = [];
  const savedTournamentIds: string[] = [];
  const savedParticipants: ParticipantSnapshot[] = [];
  const placements: ReadonlyMap<string, number | null>[] = [];
  const savedMatches: Match[] = [];
  const manualCandidates: ManualCandidate[] = [];

  const tournamentWriter = {
    byPandascoreId: async (id: number) => {
      const found = all().find((t) => t.pandascoreId === id);

      return found ? copy(Tournament, found) : null;
    },
    leagueByPandascoreId: async (id: number) => leagues.get(id) ?? null,
    load: async (id: string) => {
      const found = tournaments.get(id);

      return found ? copy(Tournament, found) : null;
    },
    manualCandidates: async () => manualCandidates,
    participants: async () => tournamentParticipants,
    save: async (tournament: Tournament) => {
      savedTournamentIds.push(tournament.id);
      tournaments.set(tournament.id, copy(Tournament, tournament));
    },
    saveLeague: async (league: League) => {
      if (league.pandascoreId !== null) {
        leagues.set(league.pandascoreId, copy(League, league));
      }
    },
    saveParticipant: async (participant: ParticipantSnapshot) => {
      savedParticipants.push(participant);
    },
    setPlacements: async (next: ReadonlyMap<string, number | null>) => {
      placements.push(next);
    },
  };

  const eventWriter: EventWriter = {
    bySerieId: async (id) => {
      const found = [...events.values()].find((e) => e.pandascoreSerieId === id);

      return found ? copy(TournamentEvent, found) : null;
    },
    load: async (id) => {
      const found = events.get(id);

      return found ? copy(TournamentEvent, found) : null;
    },
    remove: async (id) => {
      events.delete(id);
    },
    save: async (event) => {
      events.set(event.id, copy(TournamentEvent, event));
    },
    slugTaken: async (slug, except) =>
      [...events.values()].some((e) => e.slug === slug && e.id !== except),
    stageSlugTaken: async (eventId, slug, except) =>
      all().some((t) => t.event.id === eventId && t.slug === slug && t.id !== except),
    stages: async (eventId) =>
      all()
        .filter((t) => t.event.id === eventId)
        .map(({ id, name, source }) => ({ id, name, source })),
    unclaimedByName: async () => null,
  };

  const seedEvent = (fields: Partial<TournamentEvent>) => {
    const event = Object.assign(new TournamentEvent(), fields);
    events.set(event.id, event);

    return event;
  };

  const seedStage = (event: TournamentEvent, fields: Partial<Tournament>) => {
    const stage = Object.assign(new Tournament(), { event: toEventRef(event), ...fields });
    tournaments.set(stage.id, stage);

    return stage;
  };

  const eventOf = (tournamentId: string) => {
    const tournament = tournaments.get(tournamentId);

    return tournament ? events.get(tournament.event.id) : undefined;
  };

  const matchWriter = {
    byPandascoreId: async () => null,
    participants: async () => matchParticipants,
    save: async (match: Match) => {
      const { tournament, status, beginAt, endAt } = match;
      savedMatches.push(match);
      timings.set(tournament.id, [
        ...(timings.get(tournament.id) ?? []),
        { beginAt, endAt, status },
      ]);
    },
    timings: async (id: string) => timings.get(id) ?? [],
    tournament: async (id: string) => tournaments.get(id) ?? null,
    unclaimed: async () => [],
  };

  return {
    eventOf,
    eventWriter,
    events,
    manualCandidates,
    matchParticipants,
    matchWriter,
    placements,
    savedMatches,
    savedParticipants,
    savedTournamentIds,
    seedEvent,
    seedStage,
    timings,
    tournamentParticipants,
    tournamentWriter,
    tournaments,
  };
};

const serieIncident = (
  change:
    | { changeType: "creation" | "update"; command: UpsertSerieCommand }
    | { changeType: "deletion"; deletion: ProviderDeletion },
) =>
  change.changeType === "deletion"
    ? ({ id: 100, kind: "serie", modifiedAt: new Date(), ...change } satisfies CompetitionIncident)
    : ({ id: 100, kind: "serie", modifiedAt: new Date(), ...change } satisfies CompetitionIncident);

const finished = (endAt: string) => ({
  beginAt: new Date(endAt),
  endAt: new Date(endAt),
  status: "finished",
});

const matchCommand = (pandascoreId: number, status: string) => ({
  beginAt: new Date("2030-01-01"),
  forfeit: false,
  name: `Match ${pandascoreId}`,
  officialStreams: [],
  opponentPandascoreIds: [1, 2],
  opponentSlugs: [],
  pandascoreId,
  previousMatches: [],
  results: [
    { score: 3, teamPandascoreId: 1 },
    { score: 1, teamPandascoreId: 2 },
  ],
  status,
  tournamentPandascoreId: 1,
  winnerPandascoreTeamId: null,
});

describe("Competition synchronization", () => {
  const log: string[] = [];
  const upsertedPlayers: { pandascoreId: number }[] = [];
  const invalidated: string[] = [];
  let cacheFailure: Error | null = null;

  const rosters = {
    teamIdsByPandascoreIds: async () => new Map<number, string>(),
    upsertPlayer: async (player: { pandascoreId: number }) => {
      upsertedPlayers.push(player);

      return { id: String(player.pandascoreId) };
    },
    upsertTeam: async () => ({ id: "team" }),
  };

  const cache = {
    invalidateTournament: async (id: string) => {
      if (cacheFailure) {
        throw cacheFailure;
      }

      invalidated.push(id);
      log.push(`invalidate ${id}`);
    },
  };

  let events: ReturnType<typeof recordingEvents>;
  let diagnostics: ReturnType<typeof recordingDiagnostics>;
  let service: CompetitionSyncService;
  let store: ReturnType<typeof memoryStore>;
  let scopeOverrides: Partial<CompetitionWriteScope> = {};

  const seedManual = (id: string, name = "RLCS Major Paris 2026 Playoffs") =>
    store.seedStage(store.seedEvent({ id: `event-${id}`, name, slug: id }), {
      beginAt: new Date("2026-03-01T00:00Z"),
      endAt: new Date("2026-03-02T00:00Z"),
      id,
      name,
      pandascoreId: null,
      slug: `manual-${id}`,
      source: "manual",
    });

  const tx: CompetitionTransaction = {
    run: async (work) => {
      const result = await work(
        competitionScope({
          events: store.eventWriter,
          matches: matchWriterDouble(store.matchWriter),
          rosters: rosterIdentityWriter(rosters),
          tournaments: tournamentWriterDouble(store.tournamentWriter),
          ...scopeOverrides,
        }),
      );

      log.push("commit");

      return result;
    },
  };

  const rlcsMajor = { name: "RLCS Major", pandascoreId: 7, slug: "rlcs-major" };
  const parisSerie = { fullName: "Paris 2026", pandascoreId: 100, year: 2026 };

  const stageCommand = (fields: Partial<UpsertTournamentCommand>) => ({
    league: rlcsMajor,
    name: "Playoffs",
    pandascoreId: 1,
    serie: parisSerie,
    ...fields,
  });

  beforeEach(() => {
    log.length = 0;
    upsertedPlayers.length = 0;
    invalidated.length = 0;
    cacheFailure = null;
    store = memoryStore();
    scopeOverrides = {};
    events = recordingEvents();
    diagnostics = recordingDiagnostics();
    service = new CompetitionSyncService(
      tx,
      new CompetitionAfterCommit(cache, events, diagnostics),
      diagnostics,
    );
  });

  it("rejects corrupt manual identities", async () => {
    store.seedStage(store.seedEvent({ name: "Cup", slug: "cup" }), {
      id: "manual",
      pandascoreId: 99,
      source: "manual",
    });
    await expect(
      importedStage(service.upsertTournament({ name: "Provider", pandascoreId: 99 })),
    ).rejects.toThrow(/source=manual/u);
    expect(store.savedTournamentIds).toStrictEqual([]);
  });

  it("creates the event of a new serie with a frozen slug and commits before invalidating", async () => {
    const created = await importedStage(service.upsertTournament(stageCommand({})));
    expect(created).toMatchObject({ pandascoreId: 1, slug: "playoffs", source: "pandascore" });
    expect(store.eventOf(created.id)).toMatchObject({
      league: { name: "RLCS Major" },
      name: "RLCS Major Paris 2026",
      pandascoreSerieId: 100,
      slug: "rlcs-major-paris-2026",
    });
    expect(log).toStrictEqual(["commit", `invalidate ${created.id}`]);
  });

  it("files every stage of a serie under one event with distinct stage slugs", async () => {
    const first = await importedStage(service.upsertTournament(stageCommand({ pandascoreId: 1 })));
    const second = await importedStage(service.upsertTournament(stageCommand({ pandascoreId: 2 })));
    expect(second.event.id).toBe(first.event.id);
    expect([first.slug, second.slug]).toStrictEqual(["playoffs", "playoffs-2"]);
    expect(store.events.size).toBe(1);
  });

  it("keeps the event slug and stage slug when PandaScore renames them", async () => {
    const created = await importedStage(service.upsertTournament(stageCommand({})));

    const sibling = await importedStage(
      service.upsertTournament(stageCommand({ name: "Swiss", pandascoreId: 2 })),
    );

    log.length = 0;

    const renamed = await importedStage(
      service.upsertTournament(
        stageCommand({
          name: "Grand Finals",
          serie: { ...parisSerie, fullName: "Paris Major 2026" },
        }),
      ),
    );

    expect(renamed.slug).toBe("playoffs");
    expect(store.eventOf(created.id)).toMatchObject({
      name: "RLCS Major Paris Major 2026",
      slug: "rlcs-major-paris-2026",
    });
    expect(log).toStrictEqual(["commit", `invalidate ${created.id}`, `invalidate ${sibling.id}`]);
  });

  it("keeps local artwork while updating feed-owned fields", async () => {
    const event = store.seedEvent({ name: "RLCS Major Paris 2026", slug: "rlcs-major-paris-2026" });
    store.seedStage(event, {
      id: "stage",
      imageUrl: "local-art",
      name: "Playoffs",
      pandascoreId: 1,
      slug: "playoffs",
    });
    await expect(
      importedStage(service.upsertTournament(stageCommand({ name: "Group A" }))),
    ).resolves.toMatchObject({
      imageUrl: "local-art",
      name: "Group A",
      slug: "playoffs",
    });
  });

  it("moves a stage to its serie event and deletes the event it leaves empty", async () => {
    const elsewhere = store.seedEvent({ name: "Old", pandascoreSerieId: 200, slug: "old" });
    store.seedStage(elsewhere, {
      id: "stage",
      name: "Playoffs",
      pandascoreId: 1,
      slug: "playoffs",
    });
    const target = await importedStage(service.upsertTournament(stageCommand({ pandascoreId: 2 })));
    const moved = await importedStage(service.upsertTournament(stageCommand({ pandascoreId: 1 })));
    expect(moved.event.id).toBe(target.event.id);
    expect(moved.slug).toBe("playoffs-2");
    expect(store.events.has(elsewhere.id)).toBe(false);
  });

  it("gives a stage without serie its own event named after league and stage", async () => {
    const created = await importedStage(
      service.upsertTournament(
        stageCommand({ beginAt: new Date("2025-02-01"), name: "Winter Cup", serie: undefined }),
      ),
    );

    expect(store.eventOf(created.id)).toMatchObject({
      name: "RLCS Major Winter Cup",
      pandascoreSerieId: null,
      slug: "rlcs-major-winter-cup-2025",
    });
  });

  it("renames the event of a serie and invalidates its stages", async () => {
    const stage = await importedStage(service.upsertTournament(stageCommand({})));
    log.length = 0;
    await service.applyIncident(
      serieIncident({
        changeType: "update",
        command: { fullName: "Major Paris 2026", pandascoreId: 100 },
      }),
    );
    expect(store.eventOf(stage.id)).toMatchObject({
      name: "RLCS Major Paris 2026",
      slug: "rlcs-major-paris-2026",
    });
    expect(log).toStrictEqual(["commit", `invalidate ${stage.id}`]);
  });

  it("ignores a serie update that has no event yet", async () => {
    await service.applyIncident(
      serieIncident({ changeType: "creation", command: { fullName: "Paris", pandascoreId: 100 } }),
    );
    expect(store.events.size).toBe(0);
    expect(invalidated).toStrictEqual([]);
  });

  it("re-keys a merged serie event when the target serie has no event", async () => {
    const stage = await importedStage(service.upsertTournament(stageCommand({})));
    await service.applyIncident(
      serieIncident({ changeType: "deletion", deletion: { intoId: 300, kind: "merged" } }),
    );
    expect(store.eventOf(stage.id)).toMatchObject({
      pandascoreSerieId: 300,
      slug: "rlcs-major-paris-2026",
    });
  });

  it("moves the stages of a merged serie into the existing target event", async () => {
    const target = await importedStage(
      service.upsertTournament(
        stageCommand({
          pandascoreId: 9,
          serie: { fullName: "Paris Major 2026", pandascoreId: 300 },
        }),
      ),
    );

    const merged = await importedStage(service.upsertTournament(stageCommand({})));
    const oldEventId = merged.event.id;
    log.length = 0;
    await service.applyIncident(
      serieIncident({ changeType: "deletion", deletion: { intoId: 300, kind: "merged" } }),
    );
    expect(store.tournaments.get(merged.id)).toMatchObject({
      event: { id: target.event.id },
      slug: "playoffs-2",
    });
    expect(store.events.has(oldEventId)).toBe(false);
    expect(log).toStrictEqual(["commit", `invalidate ${merged.id}`]);
    await service.applyIncident(
      serieIncident({ changeType: "deletion", deletion: { intoId: 300, kind: "merged" } }),
    );
    expect(store.tournaments.get(merged.id)?.event.id).toBe(target.event.id);
  });

  it.each([{ byId: 300, entity: "serie", kind: "replaced" }, { kind: "deleted" }] as const)(
    "keeps an event on a $kind serie deletion",
    async (deletion) => {
      const stage = await importedStage(service.upsertTournament(stageCommand({})));
      await service.applyIncident(serieIncident({ changeType: "deletion", deletion }));
      expect(store.eventOf(stage.id)?.pandascoreSerieId).toBe(100);
    },
  );

  const upsertPastCup = async () => {
    await importedStage(
      service.upsertTournament({
        expectedRoster: [
          {
            players: [
              { name: "Player", pandascoreId: 1, slug: "player" },
              { name: "Sub", pandascoreId: 3, slug: "sub" },
            ],
            team: { name: "Past team", pandascoreId: 8, slug: "past-team" },
          },
        ],
        name: "Past Cup",
        pandascoreId: 42,
      }),
    );
  };

  describe("historical rosters", () => {
    it("registers the players without updating current membership", async () => {
      await upsertPastCup();

      expect(upsertedPlayers).toContainEqual({
        name: "Player",
        pandascoreId: 1,
        slug: "player",
      });
      expect(upsertedPlayers).toContainEqual({
        name: "Sub",
        pandascoreId: 3,
        slug: "sub",
      });
    });

    it("saves the participant with its players", async () => {
      await upsertPastCup();

      expect(store.savedParticipants).toContainEqual(
        expect.objectContaining({ playerIds: ["1", "3"], teamId: "team" }),
      );
    });

    it("updates the participant the tournament already has", async () => {
      store.tournamentParticipants.push(
        Object.assign(new TournamentParticipant(), {
          id: "participant",
          team: Object.assign(new Team(), { id: "team" }),
        }),
      );

      await upsertPastCup();

      expect(store.savedParticipants).toContainEqual(
        expect.objectContaining({ id: "participant", playerIds: ["1", "3"], teamId: "team" }),
      );
    });

    it("keeps a staff roster that carries a source", async () => {
      const rosterSourceUrl = "https://x.com/RLEsports/status/1";
      store.tournamentParticipants.push(
        Object.assign(new TournamentParticipant(), {
          id: "participant",
          players: [Object.assign(new Player(), { id: "staff-pick" })],
          rosterSourceUrl,
          team: Object.assign(new Team(), { id: "team" }),
        }),
      );

      await upsertPastCup();

      expect(store.savedParticipants).toContainEqual(
        expect.objectContaining({ id: "participant", playerIds: ["staff-pick"], rosterSourceUrl }),
      );
    });

    it("adds no team to participants staff corrected but still imports its players", async () => {
      store.seedStage(store.seedEvent({ id: "past", slug: "past" }), {
        id: "cup",
        name: "Past Cup",
        pandascoreId: 42,
        staffFields: ["participants"],
      });

      await upsertPastCup();

      expect(upsertedPlayers).toHaveLength(2);
      expect(store.savedParticipants).toStrictEqual([]);
    });
  });

  it("records the PandaScore winner and keeps one staff already set", async () => {
    const recorded = await importedStage(
      service.upsertTournament({
        expectedRoster: [
          { players: [], team: { name: "Winner", pandascoreId: 8, slug: "winner" } },
        ],
        name: "Playoffs",
        pandascoreId: 42,
        winnerPandascoreTeamId: 8,
      }),
    );

    expect(recorded.winner?.id).toBe(store.savedParticipants.at(-1)?.id);

    const winner = Object.assign(new TournamentParticipant(), { id: "vitality" });
    store.seedStage(store.seedEvent({ id: "kept", slug: "kept" }), {
      id: "playoffs",
      name: "Playoffs",
      pandascoreId: 7,
      slug: "playoffs",
      source: "pandascore",
      staffFields: ["winner"],
      winner,
    });

    const kept = await importedStage(
      service.upsertTournament({
        expectedRoster: [{ players: [], team: { name: "Other", pandascoreId: 9, slug: "other" } }],
        name: "Playoffs",
        pandascoreId: 7,
        winnerPandascoreTeamId: 9,
      }),
    );

    expect(kept.winner?.id).toBe("vitality");
  });

  it("stores PandaScore final ranks as participant placements and clears missing ones", async () => {
    store.tournamentParticipants.push(
      Object.assign(new TournamentParticipant(), {
        id: "dropped",
        team: Object.assign(new Team(), { id: "old", pandascoreId: 7 }),
      }),
      Object.assign(new TournamentParticipant(), { id: "unknown-team", team: null }),
    );
    await importedStage(
      service.upsertTournament({
        expectedRoster: [
          { players: [], team: { name: "Winner", pandascoreId: 8, slug: "winner" } },
        ],
        name: "Playoffs",
        pandascoreId: 42,
        standings: [
          { rank: 1, teamPandascoreId: 8 },
          { rank: 2, teamPandascoreId: 99 },
        ],
      }),
    );

    const [placements] = store.placements;
    expect(placements?.get("dropped")).toBeNull();
    expect(placements?.has("unknown-team")).toBe(false);
    expect(
      [...(placements?.values() ?? [])].toSorted((a, b) => (a ?? Infinity) - (b ?? Infinity)),
    ).toStrictEqual([1, null]);
  });

  it("leaves placements untouched when the feed carries no standings", async () => {
    await importedStage(service.upsertTournament({ name: "Playoffs", pandascoreId: 42 }));
    expect(store.placements).toStrictEqual([]);
  });

  it("preserves success after a committed write when Redis fails", async () => {
    const offline = new Error("offline");
    cacheFailure = offline;
    await expect(
      importedStage(service.upsertTournament({ name: "Cup", pandascoreId: 42 })),
    ).resolves.toMatchObject({ name: "Cup" });
    expect(diagnostics.errors).toStrictEqual([
      { cause: offline, message: "Tournament cache invalidation failed" },
    ]);
  });

  describe("end date", () => {
    it("closes a stage once every match is finished and PandaScore has no end date", async () => {
      const event = store.seedEvent({ name: "E", slug: "e" });
      store.seedStage(event, { id: "stage", name: "Playoffs", pandascoreId: 1, slug: "playoffs" });
      store.timings.set("stage", [finished("2025-03-01T10:00Z"), finished("2025-03-02T18:00Z")]);

      const upsertTournamentResult = await importedStage(
        service.upsertTournament(stageCommand({})),
      );

      expect(upsertTournamentResult.endAt).toStrictEqual(new Date("2025-03-02T18:00Z"));
    });

    it("keeps the stage open while a match remains", async () => {
      const event = store.seedEvent({ name: "E", slug: "e" });
      store.seedStage(event, { id: "stage", name: "Playoffs", pandascoreId: 1, slug: "playoffs" });
      store.timings.set("stage", [
        finished("2025-03-01T10:00Z"),
        { beginAt: new Date("2025-03-03T10:00Z"), endAt: null, status: "not_started" },
      ]);

      const upsertTournamentResult2 = await importedStage(
        service.upsertTournament(stageCommand({})),
      );

      expect(upsertTournamentResult2.endAt).toBeNull();
    });

    it("keeps the stage open when the sync adds a match to a finished stage", async () => {
      const event = store.seedEvent({ name: "E", slug: "e" });
      store.seedStage(event, { id: "stage", name: "Playoffs", pandascoreId: 1, slug: "playoffs" });
      store.timings.set("stage", [finished("2025-03-01T10:00Z")]);

      const synced = await importedStage(
        service.upsertTournament(stageCommand({}), [
          {
            beginAt: new Date("2025-03-03T10:00Z"),
            forfeit: false,
            name: "Tiebreaker",
            officialStreams: [],
            opponentSlugs: [],
            pandascoreId: 10,
            previousMatches: [],
            results: [],
            status: "not_started",
            tournamentPandascoreId: 1,
            winnerPandascoreTeamId: null,
          },
        ]),
      );

      expect(synced.endAt).toBeNull();
    });

    it("closes a finished stage from a tournament incident", async () => {
      const event = store.seedEvent({ name: "E", slug: "e" });
      store.seedStage(event, { id: "stage", name: "Playoffs", pandascoreId: 1, slug: "playoffs" });
      store.timings.set("stage", [finished("2025-03-02T18:00Z")]);
      await service.applyIncident({
        changeType: "update",
        command: stageCommand({}),
        id: 1,
        kind: "tournament",
        modifiedAt: new Date(),
      });
      expect(store.tournaments.get("stage")?.endAt).toStrictEqual(new Date("2025-03-02T18:00Z"));
    });

    it("keeps staff-corrected values over PandaScore and syncs the others", async () => {
      const event = store.seedEvent({
        name: "RLCS Paris Major",
        pandascoreSerieId: 100,
        slug: "e",
        staffFields: ["name"],
      });

      store.seedStage(event, {
        beginAt: new Date("2025-02-01"),
        endAt: new Date("2025-03-05"),
        id: "stage",
        name: "Main Event",
        pandascoreId: 1,
        slug: "playoffs",
        staffFields: ["endAt", "name", "tier"],
        tier: "s",
      });

      const synced = await importedStage(
        service.upsertTournament(
          stageCommand({
            beginAt: new Date("2025-03-01"),
            endAt: new Date("2025-04-01"),
            tier: "a",
          }),
        ),
      );

      expect(synced).toMatchObject({
        beginAt: new Date("2025-03-01"),
        endAt: new Date("2025-03-05"),
        name: "Main Event",
        tier: "s",
      });
      expect(store.eventOf("stage")?.name).toBe("RLCS Paris Major");
    });

    it("keeps the event, format and bracket staff corrected on a stage", async () => {
      await importedStage(service.upsertTournament(stageCommand({ pandascoreId: 2 })));
      const staffEvent = store.seedEvent({ id: "staff-event", name: "Staff event", slug: "s" });

      store.seedStage(staffEvent, {
        format: "2v2",
        hasBracket: true,
        id: "stage",
        name: "Playoffs",
        pandascoreId: 1,
        slug: "playoffs",
        staffFields: ["event", "format", "hasBracket"],
      });

      const synced = await importedStage(
        service.upsertTournament(stageCommand({ hasBracket: false })),
      );

      expect(synced).toMatchObject({
        event: { id: "staff-event" },
        format: "2v2",
        hasBracket: true,
        slug: "playoffs",
      });
      expect(store.events.has("staff-event")).toBe(true);
    });
  });

  describe("manual counterparts", () => {
    const beginAt = new Date("2026-03-01T12:00Z");

    it("links the manual tournament staff chose even when names differ", async () => {
      seedManual("manual", "MENA qualifier");

      const linked = await importedStage(
        service.upsertTournament(stageCommand({ beginAt }), [], "manual"),
      );

      expect(linked).toMatchObject({ id: "manual", pandascoreId: 1, source: "pandascore" });
    });

    it("folds the stage PandaScore already imported into the manual stage staff chose", async () => {
      const duplicate = await importedStage(service.upsertTournament(stageCommand({})));
      seedManual("manual", "MENA qualifier");
      const removedStages: string[][] = [];
      const removedEvents: string[] = [];
      scopeOverrides = {
        deletions: deletionWriter({
          matchIds: async () => [],
          removeAwards: async () => {},
          removeBracketLinks: async () => {},
          removeMatchResults: async () => {},
          removeMatches: async () => {},
          removeParticipants: async () => {},
          removePicks: async () => {},
          removePrizes: async () => {},
          removeStages: async (ids) => {
            removedStages.push([...ids]);

            for (const id of ids) {
              store.tournaments.delete(id);
            }
          },
        }),
        merges: mergeWriter({
          matches: async () => [],
          participants: async () => [],
          removeEvent: async (id) => {
            removedEvents.push(id);
          },
        }),
      };

      const outcome = await service.upsertTournament(stageCommand({ beginAt }), [], "manual");

      expect(outcome).toMatchObject({
        kind: "imported",
        merged: { eventId: duplicate.event.id, removedEvent: true, stageId: duplicate.id },
        tournament: { id: "manual", pandascoreId: 1, source: "pandascore" },
      });
      expect(removedStages).toStrictEqual([[duplicate.id]]);
      expect(removedEvents).toStrictEqual([duplicate.event.id]);
    });

    const sameNameCandidate = (id: string) => ({
      beginAt,
      endAt: beginAt,
      eventName: "RLCS Major Paris 2026",
      id,
      leagueId: null,
      leagueName: null,
      stageName: "Playoffs",
      teamIds: [],
    });

    const withCandidates = (ids: string[]) => {
      store.manualCandidates.push(...ids.map(sameNameCandidate));
    };

    it("links the only manual stage it clearly recognizes", async () => {
      seedManual("manual", "Playoffs");
      withCandidates(["manual"]);

      const linked = await importedStage(service.upsertTournament(stageCommand({ beginAt })));

      expect(linked).toMatchObject({ id: "manual", pandascoreId: 1, source: "pandascore" });
    });

    it("proposes an unclear link once for staff and imports nothing meanwhile", async () => {
      seedManual("manual", "Playoffs");
      seedManual("copy", "Playoffs");
      withCandidates(["manual", "copy"]);
      const proposed: unknown[] = [];
      scopeOverrides = {
        linkProposals: linkProposals({
          propose: async (change) => {
            proposed.push(change);
          },
          status: async () => (proposed.length > 0 ? "pending" : null),
        }),
      };

      const first = await service.upsertTournament(stageCommand({ beginAt }));
      const second = await service.upsertTournament(stageCommand({ beginAt }));

      expect(first).toStrictEqual({
        kind: "proposed",
        link: { confidence: 0.925, created: true, pandascoreId: 1, tournamentId: "copy" },
      });
      expect(second).toMatchObject({ kind: "proposed", link: { created: false } });
      expect(proposed).toStrictEqual([
        {
          candidates: [
            { confidence: 0.925, tournamentId: "copy" },
            { confidence: 0.925, tournamentId: "manual" },
          ],
          confidence: 0.925,
          pandascoreId: 1,
          pandascoreName: "RLCS Major Paris 2026 Playoffs",
          tournamentId: "copy",
        },
      ]);
      expect(store.savedTournamentIds).toStrictEqual([]);
    });

    it("imports a new stage once staff rejected the proposed link", async () => {
      seedManual("manual", "Playoffs");
      seedManual("copy", "Playoffs");
      withCandidates(["manual", "copy"]);
      scopeOverrides = { linkProposals: linkProposals({ status: async () => "rejected" }) };

      const imported = await importedStage(service.upsertTournament(stageCommand({ beginAt })));

      expect(imported).toMatchObject({ pandascoreId: 1, source: "pandascore" });
      expect(["manual", "copy"]).not.toContain(imported.id);
    });
  });

  describe("MatchDecided", () => {
    const teams = [1, 2].map((pandascoreId) =>
      Object.assign(new TournamentParticipant(), {
        id: `participant-${pandascoreId}`,
        team: Object.assign(new Team(), { id: `team-${pandascoreId}`, pandascoreId }),
      }),
    );

    beforeEach(() => {
      store.tournamentParticipants.push(...teams);
      store.matchParticipants.push(...teams);
    });

    it("publishes MatchDecided for decided matches only", async () => {
      await importedStage(
        service.upsertTournament(stageCommand({}), [
          matchCommand(10, "finished"),
          matchCommand(11, "running"),
        ]),
      );
      const decided = store.savedMatches.find((match) => match.pandascoreId === 10);
      expect(events.published).toStrictEqual([matchDecided(present(decided).id)]);
    });

    it("keeps the write when publication fails", async () => {
      const listener = new Error("listener");
      events.failWith(listener);
      await expect(
        importedStage(service.upsertTournament(stageCommand({}), [matchCommand(10, "finished")])),
      ).resolves.toMatchObject({ name: "Playoffs" });
      expect(diagnostics.errors).toContainEqual({
        cause: listener,
        message: "MatchDecided publication failed",
      });
    });
  });
});
