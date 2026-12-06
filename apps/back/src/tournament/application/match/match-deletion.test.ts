import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { NotFoundError } from "../../../common/domain/errors/not-found-error";
import { Match } from "../../domain/match";
import type { MatchReferences } from "../../domain/match-deletion";
import { CompetitionAfterCommit } from "../after-commit";
import type {
  CompetitionTransaction,
  CompetitionWriteScope,
  MatchQueries,
  MatchWriter,
} from "../ports";
import { MatchService } from "./match.service";

const unused = (): never => {
  throw new Error("Not part of a match deletion");
};

const match = (fields: Partial<Match> = {}) =>
  Object.assign(new Match(), {
    id: "dup",
    name: "Group A round 1",
    source: "manual",
    tournament: {
      beginAt: null,
      event: { id: "event", name: "OCE Open 1", slug: "oce-open-1" },
      id: "oce-open",
      league: null,
      name: "OCE Open 1",
      pandascoreId: null,
      pickemsEnabled: false,
      slug: "group-a",
      source: "manual",
    },
    ...fields,
  });

describe("MatchService deletion", () => {
  let stored: Match | null;
  let references: MatchReferences;
  const removed: string[] = [];
  const invalidated: string[] = [];

  const matches: MatchWriter = {
    bracket: unused,
    byPandascoreId: unused,
    load: async () => stored,
    participants: unused,
    references: async () => references,
    remove: async (id) => {
      removed.push(id);
    },
    save: unused,
    timings: unused,
    tournament: unused,
    unclaimed: unused,
  };

  const scope: CompetitionWriteScope = {
    get awards() {
      return unused();
    },
    get comments() {
      return unused();
    },
    get deletions() {
      return unused();
    },
    get events() {
      return unused();
    },
    get exclusions() {
      return unused();
    },
    get lineups() {
      return unused();
    },
    get linkProposals() {
      return unused();
    },
    matches,
    get merges() {
      return unused();
    },
    get prizes() {
      return unused();
    },
    get rosters() {
      return unused();
    },
    get tournaments() {
      return unused();
    },
  };

  const transaction: CompetitionTransaction = { run: async (work) => await work(scope) };

  const reads: MatchQueries = {
    betweenTeams: vi.fn<MatchQueries["betweenTeams"]>(),
    byIds: vi.fn<MatchQueries["byIds"]>(),
    byPlayer: vi.fn<MatchQueries["byPlayer"]>(),
    byTeam: vi.fn<MatchQueries["byTeam"]>(),
    byTournament: vi.fn<MatchQueries["byTournament"]>(),
    detail: vi.fn<MatchQueries["detail"]>(),
    list: vi.fn<MatchQueries["list"]>(),
    page: vi.fn<MatchQueries["page"]>(),
    recentByTeam: vi.fn<MatchQueries["recentByTeam"]>(),
    recentlyEnded: vi.fn<MatchQueries["recentlyEnded"]>(),
  };

  const service = new MatchService(
    reads,
    transaction,
    new CompetitionAfterCommit(
      {
        invalidateTournament: async (id) => {
          invalidated.push(id);
        },
      },
      { publish: async () => {} },
      { error: () => {} },
    ),
  );

  beforeEach(() => {
    stored = match();
    references = { comments: 0, nextMatches: 0, picks: 0 };
    removed.length = 0;
    invalidated.length = 0;
  });

  it("deletes the match and refreshes the standings of its tournament", async () => {
    await service.deleteMatch("dup");

    expect(removed).toStrictEqual(["dup"]);
    expect(invalidated).toStrictEqual(["oce-open"]);
  });

  it("refuses to delete a PandaScore match", async () => {
    stored = match({ pandascoreId: 4242, source: "pandascore" });

    await expect(service.deleteMatch("dup")).rejects.toBeInstanceOf(InvalidInputError);
    await expect(service.requireProposableDeletion("dup")).rejects.toThrow(
      "synced from PandaScore",
    );
    expect(removed).toStrictEqual([]);
    expect(invalidated).toStrictEqual([]);
  });

  it("refuses to delete a match that picks, comments or the bracket still reference", async () => {
    references = { comments: 1, nextMatches: 1, picks: 3 };

    await expect(service.deleteMatch("dup")).rejects.toThrow(
      "3 pick'em picks, 1 comment, 1 bracket match fed by it",
    );
    await expect(service.requireProposableDeletion("dup")).rejects.toBeInstanceOf(ConflictError);
    expect(removed).toStrictEqual([]);
  });

  it("reports a missing match", async () => {
    stored = null;

    await expect(service.deleteMatch("gone")).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.requireProposableDeletion("gone")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lets staff delete a start.gg match but keeps it out of proposals", async () => {
    stored = match({ source: "startgg" });

    await expect(service.requireProposableDeletion("dup")).rejects.toThrow("start.gg");
    await service.deleteMatch("dup");
    expect(removed).toStrictEqual(["dup"]);
  });

  it("checks a proposable deletion without deleting", async () => {
    await service.requireProposableDeletion("dup");

    expect(removed).toStrictEqual([]);
    expect(invalidated).toStrictEqual([]);
  });
});
