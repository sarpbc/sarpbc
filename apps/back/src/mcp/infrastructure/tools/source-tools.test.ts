import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Player } from "../../../roster/domain/player";
import { Team } from "../../../roster/domain/team";
import { League } from "../../../tournament/domain/league";
import { Match } from "../../../tournament/domain/match";
import { Tournament } from "../../../tournament/domain/tournament";
import { TournamentEvent } from "../../../tournament/domain/tournament-event";
import type { ToolArguments } from "../define-tool";
import { jsonOf } from "../../../../test/mcp-result";
import { callLog } from "./call-log.test-utils";
import type { Call } from "./call-log.test-utils";
import { sourceTools } from "./source-tools";
import type { SourceToolServices } from "./source-tools";

const SOURCE = "https://www.rocketleague.com/en/news/rlcs-official-rules";

const setup = (role: "admin" | "journalist" = "admin") => {
  vi.stubEnv("FRONT_URL", "https://sarpbc.test");
  const { calls, record } = callLog();
  const event = Object.assign(new TournamentEvent(), { id: "e1", name: "RLCS", slug: "rlcs" });

  const services = {
    catalogService: {
      setEventSource: async (id: string, sourceUrl: string | null) => {
        record("setEventSource", id, sourceUrl);

        return { event: Object.assign(event, { id, sourceUrl }), stages: [] };
      },
      setLeagueSource: async (id: string, sourceUrl: string | null) => {
        record("setLeagueSource", id, sourceUrl);

        return Object.assign(new League(), { id, name: "RLCS", sourceUrl });
      },
    },
    manualTournamentService: {
      setSource: async (id: string, sourceUrl: string | null) => {
        record("setSource", id, sourceUrl);

        return Object.assign(new Tournament(), {
          event,
          id,
          name: "Major",
          slug: "major",
          sourceUrl,
        });
      },
    },
    matchService: {
      setSource: async (id: string, sourceUrl: string | null) => {
        record("setMatchSource", id, sourceUrl);

        return Object.assign(new Match(), {
          id,
          participants: [],
          sourceUrl,
          tournament: Object.assign(new Tournament(), { event, slug: "major" }),
        });
      },
    },
    playerAwardService: {
      setSource: async (id: string, sourceUrl: string | null) => {
        record("setAwardSource", id, sourceUrl);

        return {
          awardType: "mvp" as const,
          id,
          participant: { id: "part-kc" },
          player: { id: "zen", name: "zen", slug: "zen" },
          sourceUrl,
        };
      },
    },
    playerService: {
      update: async (id: string, input: { sourceUrl?: string | null }) => {
        record("updatePlayer", id, input);

        return Object.assign(new Player(), { id, name: "zen", slug: "zen", ...input });
      },
    },
    seasonService: {
      setAwardSource: async (id: string, sourceUrl: string) => {
        record("setSeasonAwardSource", id, sourceUrl);

        return {
          awardType: "season_mvp" as const,
          id,
          player: { id: "zen", name: "zen", slug: "zen" },
          presentedBy: null,
          region: null,
          sourceUrl,
        };
      },
    },
    teamService: {
      update: async (id: string, input: { sourceUrl?: string | null }) => {
        record("updateTeam", id, input);

        return Object.assign(new Team(), { id, name: "Karmine Corp", slug: "kc", ...input });
      },
    },
  } satisfies SourceToolServices;

  const tool = sourceTools(services).find((candidate) => candidate.name === "set_source");

  if (tool === undefined) {
    throw new Error("set_source is not defined");
  }

  const run = async (input: ToolArguments) =>
    await tool.run({ email: "staff@test.com", id: "u1", role }, input);

  return { calls: calls satisfies Call[], input: z.object(tool.inputSchema), run };
};

describe("set_source", () => {
  it.each([
    ["match", "setMatchSource", ["m1", SOURCE]],
    ["tournament", "setSource", ["m1", SOURCE]],
    ["event", "setEventSource", ["m1", SOURCE]],
    ["league", "setLeagueSource", ["m1", SOURCE]],
    ["award", "setAwardSource", ["m1", SOURCE]],
    ["season_award", "setSeasonAwardSource", ["m1", SOURCE]],
    ["team", "updateTeam", ["m1", { sourceUrl: SOURCE }]],
    ["player", "updatePlayer", ["m1", { sourceUrl: SOURCE }]],
  ] as const)("changes only the source of a %s", async (target, method, args) => {
    const { calls, run } = setup();

    const result = await run({ id: "m1", sourceUrl: SOURCE, target });

    expect(calls).toStrictEqual([{ args, method }]);
    expect(jsonOf(result)).toMatchObject({ id: "m1", sourceUrl: SOURCE });
  });

  it("clears a source with null", async () => {
    const { calls, run } = setup();

    await run({ id: "p1", sourceUrl: null, target: "player" });

    expect(calls).toStrictEqual([{ args: ["p1", { sourceUrl: null }], method: "updatePlayer" }]);
  });

  it("keeps a season award source", async () => {
    const { calls, run } = setup();

    const result = await run({ id: "a1", sourceUrl: null, target: "season_award" });

    expect(result.isError).toBe(true);
    expect(calls).toStrictEqual([]);
  });

  it("refuses BLAST.tv and Liquipedia sources", () => {
    const { input } = setup();

    for (const refused of [
      "https://blast.tv/rl",
      "https://liquipedia.net/rocketleague/x",
      "https://liquipedia-mirror.example/rl",
    ]) {
      expect(input.safeParse({ id: "t1", sourceUrl: refused, target: "team" }).success).toBe(false);
    }
  });

  it("requires a manage permission", async () => {
    const { calls, run } = setup("journalist");

    const result = await run({ id: "t1", sourceUrl: SOURCE, target: "team" });

    expect(result.isError).toBe(true);
    expect(calls).toStrictEqual([]);
  });
});
