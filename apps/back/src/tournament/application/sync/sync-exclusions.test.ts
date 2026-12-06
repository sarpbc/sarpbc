import { beforeEach, describe, expect, it } from "vitest";
import {
  competitionScope,
  eventWriter,
  exclusionWriter,
  tournamentWriter,
} from "../../../../test/competition-doubles";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import type { PandascoreExclusionRef } from "../../domain/pandascore-exclusion";
import { TournamentEvent } from "../../domain/tournament-event";
import { CompetitionAfterCommit } from "../after-commit";
import type { CompetitionIncident, UpsertTournamentCommand } from "../feed";
import { memoryFeed } from "../feed.test-utils";
import type { CompetitionWriteScope } from "../ports";
import { recordingCache, recordingDiagnostics, recordingEvents } from "../ports.test-utils";
import { CompetitionSyncService } from "./competition-sync.service";
import { RecordingCompetitionSync } from "./competition-sync.test-utils";
import { SyncAllTournamentsUseCase } from "./sync-all-tournaments.use-case";
import { SyncPandascoreTournamentUseCase } from "./sync-pandascore-tournament.use-case";

const kickOff = {
  name: "Playoffs",
  pandascoreId: 42,
  serie: { fullName: "Kick-Off 2027", pandascoreId: 900, year: 2027 },
} satisfies UpsertTournamentCommand;

const matchIncident = {
  changeType: "creation",
  command: {
    forfeit: false,
    name: "Upper final",
    officialStreams: [],
    opponentSlugs: [],
    pandascoreId: 7,
    previousMatches: [],
    results: [],
    tournamentPandascoreId: 42,
    winnerPandascoreTeamId: null,
  },
  id: 1,
  kind: "match",
  modifiedAt: new Date("2027-01-10T18:00Z"),
} satisfies CompetitionIncident;

const key = ({ kind, pandascoreId }: PandascoreExclusionRef) => `${kind}:${pandascoreId}`;

describe("PandaScore exclusions in the sync", () => {
  let excluded: Set<string>;
  let cache: ReturnType<typeof recordingCache>;
  let service: CompetitionSyncService;

  const syncWith = (overrides: Partial<CompetitionWriteScope> = {}) =>
    new CompetitionSyncService(
      {
        run: async (work) =>
          await work(
            competitionScope({
              exclusions: exclusionWriter({ excluded: async (ref) => excluded.has(key(ref)) }),
              ...overrides,
            }),
          ),
      },
      new CompetitionAfterCommit(cache, recordingEvents(), recordingDiagnostics()),
      recordingDiagnostics(),
    );

  beforeEach(() => {
    excluded = new Set();
    cache = recordingCache();
    service = syncWith();
  });

  it.each([
    ["its own id", "tournament:42", "PandaScore tournament 42"],
    ["its serie", "serie:900", "PandaScore serie 900"],
  ])("refuses an explicit import of a tournament excluded by %s", async (_, exclusion, message) => {
    excluded.add(exclusion);

    const refused = service.upsertTournament(kickOff);

    await expect(refused).rejects.toBeInstanceOf(ConflictError);
    await expect(refused).rejects.toThrow(message);
    await expect(refused).rejects.toThrow(/lift the exclusion in the admin/iu);
    expect(cache.invalidated).toStrictEqual([]);
  });

  it("skips tournament incidents of an excluded tournament or serie without writing", async () => {
    excluded.add("serie:900");

    await service.applyIncident({
      changeType: "update",
      command: { ...kickOff, pandascoreId: 43 },
      id: 2,
      kind: "tournament",
      modifiedAt: new Date(),
    });

    expect(cache.invalidated).toStrictEqual([]);
  });

  it("does not backfill the tournament of a match incident once it is excluded", async () => {
    excluded.add("tournament:42");
    service = syncWith({ tournaments: tournamentWriter({ byPandascoreId: async () => null }) });

    await service.applyIncident(matchIncident, kickOff);

    expect(cache.invalidated).toStrictEqual([]);
  });

  it("skips serie updates and merges into an excluded serie", async () => {
    excluded.add("serie:900");

    const from = Object.assign(new TournamentEvent(), {
      id: "event-old",
      pandascoreSerieId: 800,
    });

    service = syncWith({
      events: eventWriter({ bySerieId: async (id) => (id === 800 ? from : null) }),
    });

    await service.applyIncident({
      changeType: "update",
      command: { fullName: "Kick-Off 2027", pandascoreId: 900 },
      id: 3,
      kind: "serie",
      modifiedAt: new Date(),
    });
    await service.applyIncident({
      changeType: "deletion",
      deletion: { intoId: 900, kind: "merged" },
      id: 800,
      kind: "serie",
      modifiedAt: new Date(),
    });

    expect(from.pandascoreSerieId).toBe(800);
    expect(cache.invalidated).toStrictEqual([]);
  });

  it("propagates the refusal of an explicit import by PandaScore id", async () => {
    excluded.add("tournament:42");
    const feed = memoryFeed();
    feed.tournamentsById.set(42, kickOff);

    const useCase = new SyncPandascoreTournamentUseCase(
      feed,
      { findById: async () => null },
      service,
    );

    await expect(useCase.executeByPandascoreId(42)).rejects.toBeInstanceOf(ConflictError);
  });

  it("leaves excluded tournaments and series out of the discovery of new tournaments", async () => {
    const feed = memoryFeed();
    const recording = new RecordingCompetitionSync();

    feed.tournaments.push(
      kickOff,
      { ...kickOff, pandascoreId: 43 },
      { name: "Open", pandascoreId: 44, serie: { pandascoreId: 901 } },
      { name: "Qualifier", pandascoreId: 45 },
    );

    const discovered = await new SyncAllTournamentsUseCase(
      feed,
      { knownPandascoreIds: async () => new Set([45]) },
      recording,
      {
        excludedIds: async () => ({ series: new Set([900]), tournaments: new Set([44]) }),
      },
    ).execute();

    expect(discovered).toStrictEqual([]);
    expect(recording.upserted).toStrictEqual([]);

    const allowed = await new SyncAllTournamentsUseCase(
      feed,
      { knownPandascoreIds: async () => new Set() },
      recording,
      { excludedIds: async () => ({ series: new Set(), tournaments: new Set([44]) }) },
    ).execute();

    expect(allowed).toStrictEqual(["42", "43", "45"]);
  });
});
