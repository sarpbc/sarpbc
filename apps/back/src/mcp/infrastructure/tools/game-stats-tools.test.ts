import { describe, expect, it } from "vitest";
import type {
  EventReplayAnalysis,
  StatsImportItem,
  StatsPlayerAccounts,
  TournamentStatsGame,
} from "@sarpbc/types";
import { jsonOf, textOf } from "../../../../test/mcp-result";
import { ConflictError } from "../../../common/domain/errors/conflict-error";
import type { StatsImport } from "../../../match-stats/domain/stats-import";
import type { ManualGameService } from "../../../match-stats/application/manual-game.service";
import type { ReplayAnalysisService } from "../../../match-stats/application/replay-analysis.service";
import type { StatsImportService } from "../../../match-stats/application/stats-import.service";
import type { StatsPlayerLinkService } from "../../../match-stats/application/stats-player-link.service";
import type { MatchScope, PlayerLink } from "../../../match-stats/application/ports";
import type { GameLocation } from "../../../match-stats/domain/replay-matching";
import { callLog } from "./call-log.test-utils";
import type { Call } from "./call-log.test-utils";
import { gameStatsTools, summarizeStatsImport } from "./game-stats-tools";

const TOOLS = [
  "set_game_stats_group",
  "import_game_stats",
  "get_game_stats_import",
  "list_unlinked_game_players",
  "link_game_player",
  "attach_replay_to_game",
  "remove_match_game",
  "remove_game_replay",
  "queue_replay_analysis",
  "get_replay_analysis",
];

const base = (replayId: string) => ({ playedAt: null, replayId, title: replayId });

const stored = (replayId: string, status: "imported" | "already_imported", gameNumber: number) => ({
  ...base(replayId),
  gameNumber,
  matchId: "m1",
  status,
});

const unmatched = (
  replayId: string,
  reason: Extract<StatsImportItem, { status: "unmatched" }>["reason"] = "unknown_teams",
  matchId: string | null = null,
) => ({
  ...base(replayId),
  blueParticipantId: null,
  matchId,
  reason,
  status: "unmatched" as const,
});

const statsImport: StatsImport = {
  createdAt: new Date("2026-06-02T10:00:00Z"),
  error: null,
  eventId: "e1",
  finishedAt: new Date("2026-06-02T10:05:00Z"),
  groupId: "rlcs-x1",
  id: "import-1",
  items: [
    stored("imported", "imported", 1),
    stored("stored", "already_imported", 2),
    unmatched("other-1"),
    unmatched("other-2", "outside_match_window"),
    unmatched("incomplete", "incomplete_series", "m2"),
    {
      ...base("failed"),
      blueParticipantId: "p1",
      gameNumber: 3,
      matchId: "m1",
      reason: "fetch_failed",
      status: "failed",
    },
  ],
  processed: 6,
  startedAt: new Date("2026-06-02T10:00:01Z"),
  status: "completed",
  total: 6,
};

const accounts: StatsPlayerAccounts = {
  players: [
    {
      games: 4,
      name: "Racer",
      platform: "steam",
      platformId: "1",
      player: null,
      team: { name: "Vitality", participantId: "p1" },
    },
    {
      games: 4,
      name: "zen",
      platform: "steam",
      platformId: "2",
      player: { id: "zen", name: "zen" },
      team: { name: "Vitality", participantId: "p1" },
    },
  ],
  rosters: [{ participantId: "p1", players: [{ id: "zen", name: "zen" }], teamName: "Vitality" }],
};

const REPLAY = "0d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const game: TournamentStatsGame = {
  blueGoals: 3,
  blueParticipantId: "p1",
  matchId: "m1",
  number: 2,
  orangeGoals: 1,
  orangeParticipantId: "p2",
  playedAt: null,
  replays: [{ ballchasingId: REPLAY, blueGoals: 3, orangeGoals: 1, playedAt: null }],
};

const fakeStatsImports = (imports: StatsImport[]) => {
  const { calls, record } = callLog();

  return {
    calls,
    request: async (eventId: string) => {
      record("request", eventId);

      return { ...statsImport, items: [], status: "pending" as const };
    },
    setGroup: async (eventId: string, group: string | null) => {
      record("setGroup", eventId, group);

      return { groupId: group, imports: [{ ...statsImport, status: "pending" as const }] };
    },
    state: async (eventId: string) => {
      record("state", eventId);

      return { groupId: imports.length > 0 ? "rlcs-x1" : null, imports };
    },
  } satisfies Pick<StatsImportService, "request" | "setGroup" | "state"> & { calls: Call[] };
};

const fakePlayerLinks = () => {
  const { calls, record } = callLog();

  return {
    accounts: async (tournamentId: string) => {
      record("accounts", tournamentId);

      return accounts;
    },
    calls,
    link: async (tournamentId: string, link: PlayerLink, scope?: MatchScope) => {
      record("link", tournamentId, link, scope);

      return 7;
    },
  } satisfies Pick<StatsPlayerLinkService, "accounts" | "link"> & { calls: Call[] };
};

const fakeManualGames = (attachFailure: Error | null) => {
  const { calls, record } = callLog();

  return {
    appendReplay: async (
      tournamentId: string,
      location: GameLocation,
      input: Parameters<ManualGameService["appendReplay"]>[2],
    ) => {
      record("appendReplay", tournamentId, location, input);

      return game;
    },
    attach: async (tournamentId: string, input: Parameters<ManualGameService["attach"]>[1]) => {
      record("attach", tournamentId, input);

      if (attachFailure) {
        throw attachFailure;
      }

      return game;
    },
    calls,
    remove: async (tournamentId: string, matchId: string, gameNumber: number) => {
      record("remove", tournamentId, matchId, gameNumber);

      return game;
    },
    removeReplay: async (tournamentId: string, location: GameLocation, replay: string) => {
      record("removeReplay", tournamentId, location, replay);

      return game;
    },
  } satisfies Pick<ManualGameService, "attach" | "appendReplay" | "remove" | "removeReplay"> & {
    calls: Call[];
  };
};

const analysisProgress = {
  counts: { done: 2, failed: 0, queued: 3, running: 1 },
  failures: [],
  notQueued: 0,
  replays: 6,
  storedBytes: 3_400_000,
  storedFiles: 2,
} satisfies EventReplayAnalysis;

const fakeReplayAnalysis = () => {
  const { calls, record } = callLog();

  return {
    calls,
    progress: async (eventId: string) => {
      record("progress", eventId);

      return await Promise.resolve(analysisProgress);
    },
    queue: async (eventId: string, reanalyse: boolean) => {
      record("queue", eventId, reanalyse);

      return await Promise.resolve(analysisProgress);
    },
  } satisfies Pick<ReplayAnalysisService, "progress" | "queue"> & { calls: Call[] };
};

const setup = (
  role: "admin" | "journalist",
  imports: StatsImport[] = [statsImport],
  attachFailure: Error | null = null,
) => {
  const statsImportService = fakeStatsImports(imports);
  const statsPlayerLinkService = fakePlayerLinks();
  const manualGameService = fakeManualGames(attachFailure);

  const replayAnalysisService = fakeReplayAnalysis();

  const tools = gameStatsTools({
    manualGameService,
    replayAnalysisService,
    statsImportService,
    statsPlayerLinkService,
  });

  const call = async (name: string, input: Record<string, string | number | boolean | null>) => {
    const tool = tools.find((defined) => defined.name === name);

    if (!tool) {
      throw new Error(`${name} is not defined`);
    }

    const result = await tool.run({ email: "staff@test.com", id: "u1", role }, input);
    const text = textOf(result);

    return { body: result.isError === true ? null : jsonOf(result), result, text };
  };

  return {
    call,
    manualGameService,
    replayAnalysisService,
    statsImportService,
    statsPlayerLinkService,
    tools,
  };
};

describe(summarizeStatsImport, () => {
  it("counts replays outside the event and lists only the ones staff should review", () => {
    const summary = summarizeStatsImport(statsImport, false);

    expect(summary.counts).toStrictEqual({
      already_imported: 1,
      failed: 1,
      imported: 1,
      unmatched: 3,
    });
    expect(summary.outsideEvent).toStrictEqual({ outside_match_window: 1, unknown_teams: 1 });
    expect(summary.toReview.map((entry) => entry.replayId)).toStrictEqual(["incomplete", "failed"]);
    expect(summary.outsideEventReplays).toBeNull();
    expect(summary.progress).toStrictEqual({ processed: 6, total: 6 });
  });

  it("lists replays outside the event on request", () => {
    expect(
      summarizeStatsImport(statsImport, true).outsideEventReplays?.map((entry) => entry.replayId),
    ).toStrictEqual(["other-1", "other-2"]);
  });
});

describe("game stats tools", () => {
  it("queues an event's replays for analysis and reports its progress", async () => {
    const { call, replayAnalysisService } = setup("admin");

    const queued = await call("queue_replay_analysis", { eventId: "e1" });
    expect(queued.body).toStrictEqual(analysisProgress);

    await call("queue_replay_analysis", { eventId: "e1", reanalyse: true });
    const { body } = await call("get_replay_analysis", { eventId: "e1" });
    expect(body).toStrictEqual(analysisProgress);
    expect(replayAnalysisService.calls).toStrictEqual([
      { args: ["e1", false], method: "queue" },
      { args: ["e1", true], method: "queue" },
      { args: ["e1"], method: "progress" },
    ]);
  });

  it("sets and clears the group of an event", async () => {
    const { call, statsImportService } = setup("admin");

    const set = await call("set_game_stats_group", { eventId: "e1", group: "rlcs-x1" });
    expect(set.body).toStrictEqual({
      groupId: "rlcs-x1",
      import: { id: "import-1", status: "pending" },
    });

    await call("set_game_stats_group", { eventId: "e1", group: null });
    expect(statsImportService.calls).toStrictEqual([
      { args: ["e1", "rlcs-x1"], method: "setGroup" },
      { args: ["e1", null], method: "setGroup" },
    ]);
  });

  it("starts an import and reports the latest one", async () => {
    const { call, statsImportService } = setup("admin");

    const callResult = await call("import_game_stats", { eventId: "e1" });
    expect(callResult.body).toStrictEqual({
      groupId: "rlcs-x1",
      id: "import-1",
      status: "pending",
    });
    expect(statsImportService.calls).toContainEqual({ args: ["e1"], method: "request" });
    const { body } = await call("get_game_stats_import", { eventId: "e1" });
    expect(body).toMatchObject({
      groupId: "rlcs-x1",
      import: { id: "import-1", status: "completed", toReview: [{}, {}] },
    });
  });

  it("answers null when the event has no import", async () => {
    const { call } = setup("admin", []);

    const callResult2 = await call("get_game_stats_import", { eventId: "e1" });
    expect(callResult2.body).toStrictEqual({
      groupId: null,
      import: null,
    });
  });

  it("lists unlinked accounts by default and linked ones on request, then links", async () => {
    const { call, statsPlayerLinkService } = setup("admin");

    const callResult3 = await call("list_unlinked_game_players", { tournamentId: "t1" });
    const unlinked = callResult3.body;
    expect(unlinked).toMatchObject({
      players: [expect.objectContaining({ name: "Racer" })],
      rosters: accounts.rosters,
    });

    const callResult4 = await call("list_unlinked_game_players", {
      includeLinked: true,
      tournamentId: "t1",
    });

    const all = callResult4.body;

    expect(all).toMatchObject({ players: [{}, {}] });

    const link = {
      platform: "steam",
      platformId: "1",
      playerId: "0f8fad5b-d9cb-469f-a165-70867728950e",
    };

    const callResult5 = await call("link_game_player", { tournamentId: "t1", ...link });
    expect(callResult5.body).toStrictEqual({
      link,
      linkedRows: 7,
    });
    expect(statsPlayerLinkService.calls).toContainEqual({
      args: ["t1", link, undefined],
      method: "link",
    });

    const matchId = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    await call("link_game_player", { tournamentId: "t1", ...link, gameNumber: 2, matchId });
    expect(statsPlayerLinkService.calls).toContainEqual({
      args: ["t1", link, { gameNumber: 2, matchId }],
      method: "link",
    });
  });

  it("attaches and removes games through the staff service", async () => {
    const { call, manualGameService } = setup("admin");

    const input = {
      blueParticipantId: "p1",
      gameNumber: 2,
      matchId: "m1",
      replay: REPLAY,
    };

    const callResult6 = await call("attach_replay_to_game", { tournamentId: "t1", ...input });
    expect(callResult6.body).toStrictEqual(game);
    expect(manualGameService.calls).toContainEqual({ args: ["t1", input], method: "attach" });

    const callResult7 = await call("remove_match_game", {
      gameNumber: 2,
      matchId: "m1",
      tournamentId: "t1",
    });

    expect(callResult7.body).toStrictEqual(game);
    expect(manualGameService.calls).toContainEqual({
      args: ["t1", "m1", 2],
      method: "remove",
    });
  });

  it("adds and removes one replay of a split game through the staff service", async () => {
    const { call, manualGameService } = setup("admin");
    const location = { matchId: "m1", number: 2 };

    const appended = await call("attach_replay_to_game", {
      addSegment: true,
      blueParticipantId: "p2",
      gameNumber: 2,
      matchId: "m1",
      replay: REPLAY,
      tournamentId: "t1",
    });

    expect(appended.body).toStrictEqual(game);
    expect(manualGameService.calls).toStrictEqual([
      {
        args: ["t1", location, { blueParticipantId: "p2", replay: REPLAY }],
        method: "appendReplay",
      },
    ]);

    const removed = await call("remove_game_replay", {
      gameNumber: 2,
      matchId: "m1",
      replay: REPLAY,
      tournamentId: "t1",
    });

    expect(removed.body).toStrictEqual(game);
    expect(manualGameService.calls).toContainEqual({
      args: ["t1", location, REPLAY],
      method: "removeReplay",
    });
  });

  it("returns a refusal as a tool error", async () => {
    const { call } = setup(
      "admin",
      [statsImport],
      new ConflictError("This replay is already attached to game 3 of KC vs BDS in RLCS."),
    );

    const { result } = await call("attach_replay_to_game", {
      blueParticipantId: "p1",
      gameNumber: 2,
      matchId: "m1",
      replay: REPLAY,
      tournamentId: "t1",
    });

    expect(result).toMatchObject({
      content: [{ text: "This replay is already attached to game 3 of KC vs BDS in RLCS." }],
      isError: true,
    });
  });

  it.each(TOOLS)("requires tournaments.manage for %s", async (name) => {
    const { call, statsImportService, statsPlayerLinkService, manualGameService } =
      setup("journalist");

    const { result, text } = await call(name, {
      blueParticipantId: "p1",
      eventId: "e1",
      gameNumber: 1,
      group: "rlcs-x1",
      matchId: "m1",
      platform: "steam",
      platformId: "1",
      playerId: "0f8fad5b-d9cb-469f-a165-70867728950e",
      replay: REPLAY,
      tournamentId: "t1",
    });

    expect(result.isError).toBe(true);
    expect(text).toContain("tournaments.manage");

    for (const service of [statsImportService, statsPlayerLinkService, manualGameService]) {
      expect(service.calls).toStrictEqual([]);
    }
  });
});
