import { describe, expect, it } from "vitest";
import { z } from "zod";
import { jsonOf, textOf } from "../../../../test/mcp-result";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { defineTool } from "../define-tool";
import type { McpUser } from "../mcp-user";
import { batchTool } from "./batch-tool";

const admin: McpUser = { email: "admin@test.com", id: "u1", role: "admin" };
const journalist: McpUser = { email: "journalist@test.com", id: "u2", role: "journalist" };

const setup = () => {
  const calls: { tool: string; input: object }[] = [];

  const tools = [
    defineTool({
      description: "Create a stage.",
      handler: async (input) => {
        calls.push({ input, tool: "create_stage" });

        return {
          result: {
            id: `stage-${input.name}`,
            participants: [{ id: "part-kc" }, { id: "part-g2" }],
          },
        };
      },
      input: { name: z.string() },
      name: "create_stage",
      permission: "tournaments.manage",
      write: true,
    }),
    defineTool({
      description: "Create a match.",
      handler: async (input) => {
        calls.push({ input, tool: "create_match" });

        if (input.name === "boom") {
          throw new InvalidInputError("The stage has no bracket");
        }

        return { result: { id: `match-${input.name}` } };
      },
      input: {
        name: z.string(),
        sides: z.array(z.string()).optional(),
        tournamentId: z.string(),
      },
      name: "create_match",
      permission: "tournaments.manage",
      write: true,
    }),
  ];

  return { batch: batchTool(tools), calls };
};

describe(batchTool, () => {
  it("passes what an earlier step returned to a later step", async () => {
    const { batch, calls } = setup();

    const result = await batch.run(admin, {
      steps: [
        { id: "stage", input: { name: "playoffs" }, tool: "create_stage" },
        {
          input: {
            name: "Final $1,000 bonus",
            sides: ["$stage.participants.0.id", "$stage.participants.1.id"],
            tournamentId: "$stage.id",
          },
          tool: "create_match",
        },
      ],
    });

    expect(result.isError).toBeUndefined();
    expect(calls[1]).toStrictEqual({
      input: {
        name: "Final $1,000 bonus",
        sides: ["part-kc", "part-g2"],
        tournamentId: "stage-playoffs",
      },
      tool: "create_match",
    });
    expect(jsonOf(result)).toMatchObject({
      completed: 2,
      failed: 0,
      steps: [
        { ok: true, step: "stage", tool: "create_stage" },
        { ok: true, result: { id: "match-Final $1,000 bonus" }, step: "#2" },
      ],
    });
  });

  it("runs nothing when a tool, a step id or a reference is wrong", async () => {
    const { batch, calls } = setup();

    const result = await batch.run(admin, {
      steps: [
        { input: { name: "x", tournamentId: "$later.id" }, tool: "create_match" },
        { id: "later", input: {}, tool: "delete_everything" },
        { id: "later", input: { name: "y" }, tool: "create_stage" },
      ],
    });

    expect(result.isError).toBe(true);
    expect(calls).toStrictEqual([]);
    expect(result.content[0]).toMatchObject({
      text: [
        "Nothing ran.",
        "#1: $later must name an earlier step.",
        'later: unknown tool "delete_everything".',
        "later: duplicate step id.",
      ].join("\n"),
    });
  });

  it("stops at the first failure and lists the steps not run", async () => {
    const { batch, calls } = setup();

    const result = await batch.run(admin, {
      steps: [
        { input: { name: "a", tournamentId: "t" }, tool: "create_match" },
        { input: { name: "boom", tournamentId: "t" }, tool: "create_match" },
        { id: "last", input: { name: "c", tournamentId: "t" }, tool: "create_match" },
      ],
    });

    expect(result.isError).toBe(true);
    expect(calls).toHaveLength(2);
    expect(jsonOf(result)).toMatchObject({
      completed: 1,
      failed: 1,
      notRun: ["last"],
      steps: [{ ok: true }, { error: "The stage has no bracket", ok: false, step: "#2" }],
    });
  });

  it("goes on after a failure on request, failing the steps that needed it", async () => {
    const { batch } = setup();

    const result = await batch.run(admin, {
      continueOnError: true,
      steps: [
        { id: "broken", input: { name: "boom", tournamentId: "t" }, tool: "create_match" },
        { input: { name: "b", tournamentId: "$broken.id" }, tool: "create_match" },
        { input: { name: "c", tournamentId: "t" }, tool: "create_match" },
        { id: "stage", input: { name: "s" }, tool: "create_stage" },
        { input: { name: "d", tournamentId: "$stage.missing" }, tool: "create_match" },
      ],
    });

    expect(jsonOf(result)).toMatchObject({
      completed: 2,
      failed: 3,
      steps: [
        { ok: false },
        { error: "$broken.id names step broken, which failed.", ok: false },
        { ok: true },
        { ok: true },
        { error: "$stage.missing is not in that step's result.", ok: false },
      ],
    });
  });

  it("keeps the permission check of every step", async () => {
    const { batch, calls } = setup();

    const result = await batch.run(journalist, {
      steps: [{ input: { name: "s" }, tool: "create_stage" }],
    });

    expect(result.isError).toBe(true);
    expect(calls).toStrictEqual([]);
    expect(textOf(result)).toContain("You need the tournaments.manage permission");
  });
});
