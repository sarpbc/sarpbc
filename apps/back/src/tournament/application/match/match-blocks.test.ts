import { describe, expect, it } from "vitest";
import { Match } from "../../domain/match";
import type { MatchListKind, MatchListQueryOptions } from "./match-list-filters";
import { findMatchBlocks } from "./match-blocks";

const stored = (id: string) => Object.assign(new Match(), { id });

const memoryReads = (
  options: { known?: Match[]; pages?: (kind: MatchListKind) => Match[] } = {},
) => {
  const { known = [], pages = () => [] } = options;
  const idLookups: string[][] = [];
  const pageQueries: [MatchListKind, MatchListQueryOptions][] = [];

  return {
    byIds: async (ids: string[]) => {
      idLookups.push(ids);

      return known.filter((match) => ids.includes(match.id));
    },
    idLookups,
    page: async (kind: MatchListKind, query: MatchListQueryOptions) => {
      pageQueries.push([kind, query]);

      return pages(kind);
    },
    pageQueries,
  };
};

describe(findMatchBlocks, () => {
  it("loads every picked match in one query and keeps each block's order", async () => {
    const reads = memoryReads({ known: [stored("b"), stored("a")] });

    const [single, manual] = await findMatchBlocks(reads, [
      { id: "a", kind: "match" },
      { ids: ["b", "missing", "a"], kind: "matches" },
    ]);

    expect(reads.idLookups).toStrictEqual([["a", "b", "missing"]]);
    expect(single?.map((match) => match.id)).toStrictEqual(["a"]);
    expect(manual?.map((match) => match.id)).toStrictEqual(["b", "a"]);
  });

  it("puts live, then upcoming, then recent results of a scope up to its limit", async () => {
    const reads = memoryReads({
      pages: (kind) => {
        if (kind === "live") {
          return [stored("live")];
        }

        if (kind === "upcoming") {
          return [stored("next"), stored("later")];
        }

        return [stored("result")];
      },
    });

    const [tournament, team] = await findMatchBlocks(reads, [
      { id: "cup", kind: "tournament", limit: 3 },
      { id: "falcons", kind: "team", limit: 10 },
    ]);

    expect(reads.pageQueries).toContainEqual(["live", { limit: 3, tournamentId: "cup" }]);
    expect(reads.pageQueries).toContainEqual(["results", { limit: 10, teamId: "falcons" }]);
    expect(tournament?.map((match) => match.id)).toStrictEqual(["live", "next", "later"]);
    expect(team?.map((match) => match.id)).toStrictEqual(["live", "next", "later", "result"]);
  });

  it("queries a tournament or team once for blocks with different limits", async () => {
    const reads = memoryReads({
      pages: (kind) => (kind === "upcoming" ? ["a", "b", "c", "d"].map(stored) : []),
    });

    const [short, long] = await findMatchBlocks(reads, [
      { id: "falcons", kind: "team", limit: 2 },
      { id: "falcons", kind: "team", limit: 4 },
    ]);

    expect(reads.pageQueries.filter(([kind]) => kind === "upcoming")).toStrictEqual([
      ["upcoming", { limit: 4, teamId: "falcons" }],
    ]);
    expect(short?.map((match) => match.id)).toStrictEqual(["a", "b"]);
    expect(long?.map((match) => match.id)).toStrictEqual(["a", "b", "c", "d"]);
  });
});
