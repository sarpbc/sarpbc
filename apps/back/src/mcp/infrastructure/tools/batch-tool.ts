import { log } from "evlog";
import { z } from "zod";
import { outcomeResult } from "../define-tool";
import type { McpTool, ToolArguments, ToolOutcome } from "../define-tool";
import type { McpUser } from "../mcp-user";

export const MAX_BATCH_STEPS = 200;

const STEP_ID = /^[A-Za-z][\w-]{0,63}$/u;

// WARNING: a reference is a whole JSON string token, never an object key, so text containing "$" is kept.
const REF_TOKEN = /"\$[A-Za-z][\w-]{0,63}\.[\w-]+(?:\.[\w-]+)*"(?!:)/gu;

const REF = /^"\$(?<step>[A-Za-z][\w-]{0,63})\.(?<path>[\w.-]+)"$/u;

const BATCH_DESCRIPTION = `Run up to ${MAX_BATCH_STEPS} tool calls in order in one request, each step able to use what an earlier step returned. Use it for any sequence: create a tournament then its matches and bracket links, propose a team then its players, set several scores. Each step runs exactly like a direct call of its tool, with the same permission checks, validation and staff review: proposals stay pending until approved in the admin app, nothing is bypassed. A string input value of the form "$<step id>.<path>" is replaced by that value of the named earlier step's result, for example "$final.id", "$stage.participants.0.id" or "$kc.entityRef"; the whole string must be the reference. A create_player or create_team proposal returns an entityRef ("proposal:<id>") that later proposals in the batch (or later calls) accept wherever they take that player or team id: create_player teamId, add_player_to_team, create_contract, add_team_alias, set_tournament_roster and set_match_lineups playerIds. Approving the create proposal first lets the others apply; rejecting it rejects them too. A direct write (create_match, update_tournament…) cannot use an entityRef: run it after approval. Steps run one after the other and the batch stops at the first failure unless continueOnError is true; nothing already done is undone, and the response lists every step's result or error and the steps not run, so fix and resend only those. References, step ids and tool names are checked before any step runs.`;

const jsonValue = z.json();

type JsonValue = z.infer<typeof jsonValue>;

const argumentsSchema = z.record(z.string(), jsonValue);

const stepSchema = z.object({
  id: z
    .string()
    .regex(STEP_ID, "Start with a letter; use letters, digits, _ or -")
    .optional()
    .describe("Name later steps use to reference this step's result (e.g. kc, final)."),
  input: argumentsSchema
    .optional()
    .describe(
      "The tool's arguments, as for a direct call, with optional $<step id>.<path> references.",
    ),
  tool: z.string().min(1).describe("Name of the tool to call (e.g. create_match)."),
});

type Step = z.infer<typeof stepSchema>;

type StepArguments = z.infer<typeof argumentsSchema>;

const batchInput = {
  continueOnError: z
    .boolean()
    .optional()
    .describe(
      "Keep running after a failed step; steps referencing a failed step fail too. Defaults to false.",
    ),
  steps: z.array(stepSchema).min(1).max(MAX_BATCH_STEPS).describe("The calls, in order."),
};

interface StepReport {
  step: string;
  tool: string;
  ok: boolean;
  result?: object;
  error?: string;
}

interface BatchReport {
  completed: number;
  failed: number;
  notRun?: string[];
  steps: StepReport[];
}

type Resolution = { ok: true; input: StepArguments } | { ok: false; error: string };

const labelOf = (step: Step, index: number) => step.id ?? `#${index + 1}`;

const parseRef = (token: string) => REF.exec(token)?.groups ?? { path: "", step: "" };

const referencedSteps = (input: StepArguments) =>
  (JSON.stringify(input).match(REF_TOKEN) ?? []).map((token) => parseRef(token).step);

const child = (value: JsonValue | undefined, key: string) => {
  if (Array.isArray(value)) {
    return /^\d+$/u.test(key) ? value[Number(key)] : undefined;
  }

  return value instanceof Object && Object.hasOwn(value, key) ? value[key] : undefined;
};

const valueAt = (value: JsonValue, path: string) => {
  let current: JsonValue | undefined = value;

  for (const key of path.split(".")) {
    current = child(current, key);
  }

  return current;
};

const resolve = (input: StepArguments, results: ReadonlyMap<string, JsonValue>): Resolution => {
  const errors: string[] = [];

  const text = JSON.stringify(input).replaceAll(REF_TOKEN, (token) => {
    const { step, path } = parseRef(token);
    const result = results.get(step);
    const value = result === undefined ? undefined : valueAt(result, path);

    if (result === undefined) {
      errors.push(`$${step}.${path} names step ${step}, which failed.`);
    } else if (value === undefined) {
      errors.push(`$${step}.${path} is not in that step's result.`);
    }

    return JSON.stringify(value ?? null);
  });

  if (errors.length > 0) {
    return { error: errors.join(" "), ok: false };
  }

  return { input: argumentsSchema.parse(JSON.parse(text)), ok: true };
};

const planErrors = (steps: Step[], tools: ReadonlyMap<string, McpTool>) => {
  const seen = new Set<string>();

  return steps.flatMap((step, index) => {
    const label = labelOf(step, index);

    const errors = [
      ...(tools.has(step.tool) ? [] : [`${label}: unknown tool "${step.tool}".`]),
      ...(step.id !== undefined && seen.has(step.id) ? [`${label}: duplicate step id.`] : []),
      ...referencedSteps(step.input ?? {})
        .filter((id) => !seen.has(id))
        .map((id) => `${label}: $${id} must name an earlier step.`),
    ];

    if (step.id !== undefined) {
      seen.add(step.id);
    }

    return errors;
  });
};

const runStep = async (
  tool: McpTool,
  user: McpUser,
  input: StepArguments,
  results: ReadonlyMap<string, JsonValue>,
): Promise<ToolOutcome> => {
  const resolution = resolve(input, results);

  if (!resolution.ok) {
    return resolution;
  }

  return await tool.execute(user, resolution.input satisfies ToolArguments);
};

export const batchTool = (tools: readonly McpTool[]) => {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const schema = z.object(batchInput);

  const execute = async (user: McpUser, input: ToolArguments): Promise<ToolOutcome> => {
    const parsed = schema.safeParse(input);

    if (!parsed.success) {
      return { error: z.prettifyError(parsed.error), ok: false };
    }

    const { steps, continueOnError = false } = parsed.data;
    const problems = planErrors(steps, byName);

    if (problems.length > 0) {
      return { error: `Nothing ran.\n${problems.join("\n")}`, ok: false };
    }

    const results = new Map<string, JsonValue>();
    const reports: StepReport[] = [];

    const run = async (index: number): Promise<void> => {
      const step = steps.at(index);
      const tool = byName.get(step?.tool ?? "");

      if (step === undefined || tool === undefined) {
        return;
      }

      const outcome = await runStep(tool, user, step.input ?? {}, results);
      const label = labelOf(step, index);

      if (!outcome.ok) {
        reports.push({ error: outcome.error, ok: false, step: label, tool: step.tool });

        if (continueOnError) {
          await run(index + 1);
        }

        return;
      }

      if (step.id !== undefined) {
        const serialized = JSON.stringify(outcome.data);
        results.set(step.id, jsonValue.parse(JSON.parse(serialized)));
      }

      reports.push({ ok: true, result: outcome.data, step: label, tool: step.tool });
      await run(index + 1);
    };

    await run(0);

    const failed = reports.filter(({ ok }) => !ok).length;
    const notRun = steps.slice(reports.length).map(labelOf);
    const report: BatchReport = { completed: reports.length - failed, failed, steps: reports };

    if (notRun.length > 0) {
      report.notRun = notRun;
    }

    log.info({
      component: "McpTool",
      message: `batch ran ${reports.length} of ${steps.length} steps`,
      tool: "batch",
      userId: user.id,
    });

    return failed > 0 ? { error: JSON.stringify(report), ok: false } : { data: report, ok: true };
  };

  return {
    annotations: { openWorldHint: false, readOnlyHint: false },
    description: BATCH_DESCRIPTION,
    execute,
    inputSchema: batchInput,
    name: "batch",
    run: async (user, input) => outcomeResult(await execute(user, input)),
  } satisfies McpTool;
};
