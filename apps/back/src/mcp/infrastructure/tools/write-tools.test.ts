import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Match } from "../../../tournament/domain/match";
import { Tournament } from "../../../tournament/domain/tournament";
import { TournamentParticipant } from "../../../tournament/domain/tournament-participant";
import { Team } from "../../../roster/domain/team";
import type { McpTool, ToolArguments } from "../define-tool";
import { jsonOf } from "../../../../test/mcp-result";
import { callLog } from "./call-log.test-utils";
import type { Call } from "./call-log.test-utils";
import { writeTools } from "./write-tools";
import type { WriteToolServices } from "./write-tools";

type MatchServices = WriteToolServices["matchService"];

type ManualTournaments = WriteToolServices["manualTournamentService"];

const fakeMatches = (match: Match) => {
  const { calls, record } = callLog();

  return {
    calls,
    createEmptyBracket: async (...args: Parameters<MatchServices["createEmptyBracket"]>) => {
      record("createEmptyBracket", ...args);

      return [match];
    },
    createMatch: async (...args: Parameters<MatchServices["createMatch"]>) => {
      record("createMatch", ...args);

      return match;
    },
    setForfeit: async (...args: Parameters<MatchServices["setForfeit"]>) => {
      record("setForfeit", ...args);

      return match;
    },
    setGameVods: async (...args: Parameters<MatchServices["setGameVods"]>) => {
      record("setGameVods", ...args);

      return match;
    },
    setMatchWinner: async (...args: Parameters<MatchServices["setMatchWinner"]>) => {
      record("setMatchWinner", ...args);

      return match;
    },
    updateMatch: async (...args: Parameters<MatchServices["updateMatch"]>) => {
      record("updateMatch", ...args);

      return match;
    },
  } satisfies MatchServices & { calls: Call[] };
};

const fakeManualTournaments = (tournament: Tournament) => {
  const { calls, record } = callLog();

  return {
    calls,
    create: async (...args: Parameters<ManualTournaments["create"]>) => {
      record("create", ...args);

      return tournament;
    },
    setWinner: async (...args: Parameters<ManualTournaments["setWinner"]>) => {
      record("setWinner", ...args);

      return tournament;
    },
    update: async (...args: Parameters<ManualTournaments["update"]>) => {
      record("update", ...args);

      return tournament;
    },
  } satisfies ManualTournaments & { calls: Call[] };
};

const services = () => ({
  manualTournamentService: {
    create: vi.fn<WriteToolServices["manualTournamentService"]["create"]>(),
    setWinner: vi.fn<WriteToolServices["manualTournamentService"]["setWinner"]>(),
    update: vi.fn<WriteToolServices["manualTournamentService"]["update"]>(),
  },
  newsService: {
    create: vi.fn<WriteToolServices["newsService"]["create"]>(),
    findOneAdminByIdOrSlug: vi.fn<WriteToolServices["newsService"]["findOneAdminByIdOrSlug"]>(),
    update: vi.fn<WriteToolServices["newsService"]["update"]>(),
  },
  pandascoreNewTournamentsSync: {
    execute: vi.fn<WriteToolServices["pandascoreNewTournamentsSync"]["execute"]>(),
  },
  pandascoreTournamentSync: {
    execute: vi.fn<WriteToolServices["pandascoreTournamentSync"]["execute"]>(),
    executeByPandascoreId:
      vi.fn<WriteToolServices["pandascoreTournamentSync"]["executeByPandascoreId"]>(),
  },
  playerService: {
    findById: vi.fn<WriteToolServices["playerService"]["findById"]>(),
    findBySlug: vi.fn<WriteToolServices["playerService"]["findBySlug"]>(),
  },
  teamService: {
    findById: vi.fn<WriteToolServices["teamService"]["findById"]>(),
    findBySlug: vi.fn<WriteToolServices["teamService"]["findBySlug"]>(),
  },
  tournaments: {
    findById: vi.fn<WriteToolServices["tournaments"]["findById"]>(),
  },
});

const defined = (tools: McpTool[], name: string) => {
  const tool = tools.find((candidate) => candidate.name === name);

  if (!tool) {
    throw new Error(`${name} is not defined`);
  }

  return tool;
};

const textOf = (result: { content: { type: string; text?: string }[] }) =>
  result.content[0]?.text ?? "";

const setup = (role: "admin" | "journalist") => {
  vi.stubEnv("FRONT_URL", "https://sarpbc.test");

  const match = Object.assign(new Match(), {
    id: "m1",
    name: "Final",
    participants: [],
    publicId: 12,
    tournament: { event: { slug: "worlds" }, slug: "playoffs" },
    vods: [{ game: 5, language: "fr", source: "youtube", url: "https://youtu.be/g5?t=95" }],
  });

  const matchService = fakeMatches(match);

  const tool = defined(
    writeTools({
      ...services(),
      matchService,
    }),
    "set_match_game_vods",
  );

  return {
    matchService,
    run: async (input: ToolArguments) =>
      await tool.run({ email: "staff@test.com", id: "u1", role }, input),
    tool,
  };
};

describe("set_match_game_vods", () => {
  const links = [{ language: "fr", url: "https://youtu.be/g5?t=95" }];

  it("replaces one game's links and returns the match VODs", async () => {
    const { matchService, run } = setup("admin");
    const result = await run({ game: 5, links, matchId: "m1" });
    expect(matchService.calls).toContainEqual({ args: ["m1", 5, links], method: "setGameVods" });
    const matchUrl: unknown = expect.stringMatching(/^https:\/\/sarpbc\.test\/matches\/12\//u);

    expect(jsonOf(result)).toStrictEqual({
      id: "m1",
      url: matchUrl,
      vods: [{ game: 5, language: "fr", source: "youtube", url: "https://youtu.be/g5?t=95" }],
    });
  });

  it("validates its input shape", () => {
    const { tool } = setup("admin");
    const schema = z.object(tool.inputSchema);
    expect(schema.safeParse({ game: 0, links, matchId: "m1" }).success).toBe(false);
    expect(
      schema.safeParse({ game: 1, links: [{ language: "fra", url: "x" }], matchId: "m1" }).success,
    ).toBe(false);
    expect(schema.safeParse({ game: 1, links: [], matchId: "m1" }).success).toBe(true);
  });

  it("requires tournaments.manage", async () => {
    const { matchService, run } = setup("journalist");
    const runResult = await run({ game: 5, links, matchId: "m1" });
    expect(runResult.isError).toBe(true);
    expect(matchService.calls).toStrictEqual([]);
  });
});

const side = (id: string, teamId: string, slug: string, name: string) =>
  Object.assign(new TournamentParticipant(), {
    id,
    team: Object.assign(new Team(), { id: teamId, name, slug }),
  });

interface KnownTournament {
  tournament: Tournament | null;
}

const setupCreateMatch = (
  source: "manual" | "startgg" = "manual",
  role: "admin" | "journalist" = "admin",
) => {
  vi.stubEnv("FRONT_URL", "https://sarpbc.test");
  const kc = side("p-kc", "team-kc", "karmine-corp", "Karmine Corp");
  const m8 = side("p-m8", "team-m8", "gentle-mates", "Gentle Mates");

  const outsider = Object.assign(new Team(), {
    id: "team-out",
    name: "Outsider",
    slug: "outsider",
  });

  const tournament = Object.assign(new Tournament(), {
    endAt: null,
    event: { id: "event", name: "Coupe", slug: "cdf" },
    id: "cup",
    imageUrl: null,
    name: "Coupe",
    participants: [kc, m8],
    slug: "coupe",
    source,
  });

  const match = Object.assign(new Match(), {
    id: "m1",
    name: "Bo5",
    participants: [kc, m8],
    publicId: 12,
    tournament: { event: { slug: "cdf" }, slug: "coupe" },
  });

  const clubs = [kc.team, m8.team, outsider];

  const matchService = fakeMatches(match);
  const known: KnownTournament = { tournament };

  const tournaments = {
    findById: async (id: string) => (id === known.tournament?.id ? known.tournament : null),
  };

  const teamService = {
    findById: async (id: string) => clubs.find((club) => club.id === id) ?? null,
    findBySlug: async (slug: string) => clubs.find((club) => club.slug === slug) ?? null,
  };

  const manualTournamentService = fakeManualTournaments(tournament);

  const tools = writeTools({
    ...services(),
    manualTournamentService,
    matchService,
    teamService,
    tournaments,
  });

  const registered = (name: string) => defined(tools, name);

  const call = async (
    name: string,
    args: {
      tournamentId?: string;
      name?: string;
      teams?: string[];
      participantIds?: (string | null)[];
      numberOfGames?: number | null;
      previousMatches?: { previousMatchId: string; type: string }[];
      beginAt?: string;
      endAt?: string;
      source?: "manual" | "startgg";
      teamIds?: string[];
      eventId?: string;
    },
  ) => {
    const result = await registered(name).run({ email: "staff@test.com", id: "u1", role }, args);
    const text = textOf(result);

    return { body: result.isError === true ? null : jsonOf(result), result, text };
  };

  return { call, known, manualTournamentService, matchService, registered };
};

describe("create_match participants", () => {
  it("resolves team slugs to participant ids and returns them", async () => {
    const { matchService, call } = setupCreateMatch();

    const { body } = await call("create_match", {
      name: "Bo5",
      teams: ["karmine-corp", "gentle-mates"],
      tournamentId: "cup",
    });

    expect(matchService.calls).toContainEqual({
      args: [
        "cup",
        {
          beginAt: undefined,
          endAt: undefined,
          name: "Bo5",
          numberOfGames: undefined,
          participantIds: ["p-kc", "p-m8"],
          results: undefined,
          status: undefined,
        },
      ],
      method: "createMatch",
    });
    expect(body).toHaveProperty("participants", [
      {
        id: "p-kc",
        name: "Karmine Corp",
        players: [],
        rosterSourceUrl: null,
        team: { id: "team-kc", name: "Karmine Corp", slug: "karmine-corp" },
      },
      {
        id: "p-m8",
        name: "Gentle Mates",
        players: [],
        rosterSourceUrl: null,
        team: { id: "team-m8", name: "Gentle Mates", slug: "gentle-mates" },
      },
    ]);
  });

  it("reports a missing tournament", async () => {
    const { known, matchService, call } = setupCreateMatch();
    known.tournament = null;

    const { result, text } = await call("create_match", {
      name: "Bo5",
      participantIds: ["p-kc", "p-m8"],
      tournamentId: "missing",
    });

    expect(result.isError).toBe(true);
    expect(text).toContain('Tournament "missing" was not found');
    expect(matchService.calls).toStrictEqual([]);
  });

  it("rejects a team that is not registered without creating a match", async () => {
    const { matchService, call } = setupCreateMatch();

    const { result, text } = await call("create_match", {
      name: "Bo5",
      teams: ["outsider", "karmine-corp"],
      tournamentId: "cup",
    });

    expect(result.isError).toBe(true);
    expect(text).toContain('Team "Outsider" (outsider) is not registered in "Coupe"');
    expect(matchService.calls).toStrictEqual([]);
  });

  it("does not return participants of a start.gg tournament", async () => {
    const { call } = setupCreateMatch("startgg");

    const created = await call("create_match", {
      name: "Bo5",
      participantIds: ["p-kc", "p-m8"],
      tournamentId: "cup",
    });

    expect(created.body).not.toHaveProperty("participants");

    const tournament = await call("create_tournament", {
      beginAt: "2026-11-02",
      endAt: "2026-11-03",
      name: "Hidden",
      source: "startgg",
    });

    expect(tournament.body).not.toHaveProperty("participants");

    const updated = await call("update_tournament", {
      teamIds: ["11111111-1111-4111-8111-111111111111"],
      tournamentId: "cup",
    });

    expect(updated.body).not.toHaveProperty("participants");
  });

  it("returns participants after creating or updating a manual tournament", async () => {
    const { call } = setupCreateMatch();

    const created = await call("create_tournament", {
      beginAt: "2026-11-02",
      endAt: "2026-11-03",
      name: "Coupe",
    });

    expect(created.body).toMatchObject({ participants: [{ id: "p-kc" }, { id: "p-m8" }] });
    const updated = await call("update_tournament", { name: "Coupe", tournamentId: "cup" });
    expect(updated.body).toMatchObject({ participants: [{}, {}] });
  });

  it("passes the target event of a stage and returns it", async () => {
    const { manualTournamentService, call } = setupCreateMatch();
    const eventId = "0b6f2d3e-6c1a-4b8e-9a51-2f7c3d4e5a6b";
    const created = await call("create_tournament", { eventId, name: "Finals" });
    expect(manualTournamentService.calls).toContainEqual({
      args: [{ eventId, name: "Finals" }],
      method: "create",
    });
    expect(created.body).toHaveProperty("event", { id: "event", name: "Coupe", slug: "cdf" });
    await call("update_tournament", { eventId, tournamentId: "cup" });
    expect(manualTournamentService.calls).toContainEqual({
      args: ["cup", { eventId }],
      method: "update",
    });
  });

  it("accepts teams without participantIds and requires tournaments.manage", async () => {
    const { registered, matchService, call } = setupCreateMatch("manual", "journalist");
    const schema = z.object(registered("create_match").inputSchema);
    expect(
      schema.safeParse({
        name: "Bo5",
        teams: ["karmine-corp", "gentle-mates"],
        tournamentId: "cup",
      }).success,
    ).toBe(true);

    const callResult = await call("create_match", {
      name: "Bo5",
      teams: ["a", "b"],
      tournamentId: "cup",
    });

    expect(callResult.result.isError).toBe(true);
    expect(matchService.calls).toStrictEqual([]);
  });

  it("creates a bye match with one team and the winner of a feeder on the other side", async () => {
    const { matchService, call } = setupCreateMatch();
    const previousMatches = [{ previousMatchId: "wr1-m1", type: "winner" }];

    const { result } = await call("create_match", {
      name: "Upper Round 2",
      numberOfGames: 5,
      previousMatches,
      teams: ["karmine-corp"],
      tournamentId: "cup",
    });

    expect(result.isError).not.toBe(true);
    expect(matchService.calls).toContainEqual({
      args: [
        "cup",
        expect.objectContaining({ numberOfGames: 5, participantIds: ["p-kc"], previousMatches }),
      ],
      method: "createMatch",
    });
  });

  it("creates a match with no team and an unknown best-of", async () => {
    const { matchService, call } = setupCreateMatch();

    await call("create_match", { name: "Grand Final", numberOfGames: null, tournamentId: "cup" });

    expect(matchService.calls).toContainEqual({
      args: ["cup", expect.objectContaining({ numberOfGames: undefined, participantIds: [] })],
      method: "createMatch",
    });
  });
});

const setupBracket = (source: "manual" | "pandascore" | "startgg") => {
  vi.stubEnv("FRONT_URL", "https://sarpbc.test");
  const stage = { event: { slug: "cdf-2026" }, slug: "finals", source, streams: [] };

  const match = Object.assign(new Match(), {
    id: "final",
    name: "Grand Final",
    previousMatches: [
      {
        id: "l1",
        match: { id: "final" },
        previousMatch: { id: "semi-1" },
        slot: 0,
        type: "winner",
      },
    ],
    publicId: 3,
    source,
    tournament: { ...stage, eventStreams: [] },
  });

  const matchService = fakeMatches(match);
  const tournament = Object.assign(new Tournament(), { id: "finals", ...stage });
  const manualTournamentService = fakeManualTournaments(tournament);

  const tools = writeTools({
    ...services(),
    manualTournamentService,
    matchService,
    tournaments: { findById: async () => tournament },
  });

  const run = async (name: string, input: ToolArguments) =>
    await defined(tools, name).run({ email: "staff@test.com", id: "u1", role: "admin" }, input);

  return { manualTournamentService, matchService, run, tools };
};

describe("bracket tools", () => {
  it("forwards bracket links and participants to update_match", async () => {
    const { matchService, run } = setupBracket("manual");
    const previousMatches = [{ previousMatchId: "semi-1", slot: 0, type: "winner" }];

    const result = await run("update_match", {
      matchId: "final",
      participantIds: [null, "a"],
      previousMatches,
    });

    expect(matchService.calls).toContainEqual({
      args: ["final", expect.objectContaining({ participantIds: [null, "a"], previousMatches })],
      method: "updateMatch",
    });
    expect(jsonOf(result)).toHaveProperty("previousMatches", previousMatches);
    expect(jsonOf(result)).toHaveProperty("sides", [null, null]);
  });

  it("forwards a new name, best-of length and schedule to update_match", async () => {
    const { matchService, run } = setupBracket("manual");

    await run("update_match", {
      beginAt: "2026-11-12T18:00:00+01:00",
      matchId: "final",
      name: "Grand Final",
      numberOfGames: 7,
    });

    expect(matchService.calls).toContainEqual({
      args: [
        "final",
        expect.objectContaining({
          beginAt: new Date("2026-11-12T17:00:00Z"),
          name: "Grand Final",
          numberOfGames: 7,
        }),
      ],
      method: "updateMatch",
    });
  });

  it("declares a forfeit with its source and clears it without one", async () => {
    const { matchService, run } = setupBracket("manual");
    const sourceUrl = "https://www.start.gg/tournament/cup/event/main/set/1";

    await run("set_match_forfeit", { matchId: "final", participantId: "b", sourceUrl });
    await run("set_match_forfeit", { matchId: "final", participantId: null });

    expect(matchService.calls).toStrictEqual([
      { args: ["final", "b", sourceUrl], method: "setForfeit" },
      { args: ["final", null, undefined], method: "setForfeit" },
    ]);
  });

  it("refuses a forfeit without a source", async () => {
    const { matchService, run } = setupBracket("manual");

    const result = await run("set_match_forfeit", { matchId: "final", participantId: "b" });

    expect(result.isError).toBe(true);
    expect(matchService.calls).toStrictEqual([]);
  });

  it("refuses more than two feeders and bracket sizes other than 4, 8 or 16", () => {
    const { tools } = setupBracket("manual");
    const update = z.object(defined(tools, "update_match").inputSchema);
    const link = { previousMatchId: "m", type: "winner" };
    expect(
      update.safeParse({ matchId: "final", previousMatches: [link, link, link] }).success,
    ).toBe(false);
    const generate = z.object(defined(tools, "create_empty_bracket").inputSchema);
    expect(generate.safeParse({ teams: 8, tournamentId: "finals" }).success).toBe(true);
    expect(generate.safeParse({ teams: 6, tournamentId: "finals" }).success).toBe(false);
  });

  it("keeps generated start.gg matches out of the response", async () => {
    const { matchService, run } = setupBracket("startgg");

    const body = jsonOf(await run("create_empty_bracket", { teams: 4, tournamentId: "finals" }));

    expect(matchService.calls).toContainEqual({
      args: ["finals", { numberOfGames: undefined, teams: 4 }],
      method: "createEmptyBracket",
    });
    expect(body).toMatchObject({ created: 1 });
    expect(body).not.toHaveProperty("matches");
  });

  it("lists generated manual matches with their links", async () => {
    const { run } = setupBracket("manual");

    const body = jsonOf(await run("create_empty_bracket", { teams: 4, tournamentId: "finals" }));

    expect(body).toMatchObject({
      matches: [{ previousMatches: [{ previousMatchId: "semi-1", slot: 0, type: "winner" }] }],
    });
  });
});

describe("set_tournament_winner", () => {
  const sourceUrl = "https://www.rocketleague.com/en/news/rlcs-official-rules";
  const participantId = "59f3dff8-81cc-4aed-b3af-10df7ae21d69";

  it("sets the winner and can clear it", async () => {
    const { known, manualTournamentService, registered } = setupCreateMatch();
    const winner = known.tournament?.participants[0] ?? null;

    if (known.tournament && winner) {
      known.tournament.winner = winner;
    }

    const tool = registered("set_tournament_winner");

    const run = async (args: {
      participantId: string | null;
      sourceUrl?: string;
      tournamentId: string;
    }) => await tool.run({ email: "staff@test.com", id: "u1", role: "admin" }, args);

    const set = jsonOf(await run({ participantId, sourceUrl, tournamentId: "cup" }));

    expect(manualTournamentService.calls).toContainEqual({
      args: ["cup", participantId, sourceUrl],
      method: "setWinner",
    });
    expect(set).toMatchObject({
      id: "cup",
      name: "Coupe",
      source: "manual",
      url: "https://sarpbc.test/tournaments/cdf/coupe",
      winnerId: "p-kc",
    });

    if (known.tournament) {
      known.tournament.winner = null;
    }

    const cleared = jsonOf(await run({ participantId: null, tournamentId: "cup" }));

    expect(manualTournamentService.calls).toContainEqual({
      args: ["cup", null, undefined],
      method: "setWinner",
    });
    expect(cleared).toMatchObject({ winnerId: null });
  });

  it("rejects a non-uuid participant and a journalist", async () => {
    const { manualTournamentService, registered } = setupCreateMatch("manual", "journalist");
    const tool = registered("set_tournament_winner");
    const schema = z.object(tool.inputSchema);

    expect(schema.safeParse({ participantId: "vitality", tournamentId: "cup" }).success).toBe(
      false,
    );
    expect(schema.safeParse({ participantId: null, tournamentId: "cup" }).success).toBe(true);

    const refused = await tool.run(
      { email: "staff@test.com", id: "u1", role: "journalist" },
      { participantId, tournamentId: "cup" },
    );

    expect(refused.isError).toBe(true);
    expect(manualTournamentService.calls).toStrictEqual([]);
  });
});
