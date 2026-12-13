import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { StaffPermission } from "@sarpbc/types";
import { log } from "evlog";
import { z } from "zod";
import type { McpUser } from "./mcp-user";
import { roleHasPermission } from "../../user/domain/staff-access";
import { extractErrorMessage, textToolResult, toolErrorResult } from "./tool-result";

type ToolInput<Fields extends Record<string, z.ZodType>> = z.infer<z.ZodObject<Fields>>;

export type ToolArguments = ToolInput<Record<string, z.ZodType>>;

interface ToolSpec<Fields extends Record<string, z.ZodType>> {
  name: string;
  description: string;
  input: Fields;
}

type ToolData = object;

export interface ToolWrite<Result = object> {
  result: Result;
  entityId?: string;
  sourceUrl?: string;
}

interface ReadToolSpec<Fields extends Record<string, z.ZodType>> extends ToolSpec<Fields> {
  write?: false;
  /** Without a permission, any valid token may read. With several, any one of them is enough. */
  permission?: StaffPermission | readonly StaffPermission[];
  handler: (input: ToolInput<Fields>, user: McpUser) => Promise<ToolData>;
}

interface WriteToolSpec<Fields extends Record<string, z.ZodType>> extends ToolSpec<Fields> {
  write: true;
  /** With several, any one of them opens the tool; the handler checks the one its change needs. */
  permission: StaffPermission | readonly StaffPermission[];
  handler: (input: ToolInput<Fields>, user: McpUser) => Promise<ToolWrite>;
}

export type ToolOutcome = { ok: true; data: ToolData } | { ok: false; error: string };

export interface McpTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, z.ZodType>;
  readonly annotations: ToolAnnotations;
  execute: (user: McpUser, input: ToolArguments) => Promise<ToolOutcome>;
  run: (user: McpUser, input: ToolArguments) => Promise<CallToolResult>;
}

const listOr = (items: readonly string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} or ${items.at(-1)}` : items.join("");

const asError = (cause: unknown) => (cause instanceof Error ? cause : new Error(String(cause)));

const failed = (error: string) => ({ error, ok: false }) satisfies ToolOutcome;

// WARNING: compact JSON; indentation costs the model about a third more tokens for nothing.
export const outcomeResult = (outcome: ToolOutcome) =>
  outcome.ok ? textToolResult(JSON.stringify(outcome.data)) : toolErrorResult(outcome.error);

/**
 * The one way to declare an MCP tool: it owns the permission gate, the logging and the
 * "Requires …" description suffix, so a tool states its name and permission once.
 */
export const defineTool = <Fields extends Record<string, z.ZodType>>(
  spec: ReadToolSpec<Fields> | WriteToolSpec<Fields>,
) => {
  const permissions = [spec.permission ?? []].flat();
  const inputSchema = z.object(spec.input);

  const execute = async (user: McpUser, input: ToolArguments): Promise<ToolOutcome> => {
    const allowed =
      permissions.length === 0 ||
      permissions.some((permission) => roleHasPermission(user.role, permission));

    if (!allowed) {
      return failed(
        `You need the ${permissions.join(" or ")} permission. Ask an admin to update your staff role.`,
      );
    }

    try {
      const parsed = inputSchema.safeParse(input);

      if (!parsed.success) {
        return failed(z.prettifyError(parsed.error));
      }

      if (spec.write !== true) {
        return { data: await spec.handler(parsed.data, user), ok: true };
      }

      const { result, entityId, sourceUrl } = await spec.handler(parsed.data, user);
      log.info({
        component: "McpTool",
        entityId,
        message: `${spec.name} completed`,
        sourceUrl,
        tool: spec.name,
        userId: user.id,
      });

      return { data: result, ok: true };
    } catch (error) {
      log.error({
        component: "McpTool",
        error: asError(error),
        message: `${spec.name} failed`,
        tool: spec.name,
        userId: user.id,
      });

      return failed(extractErrorMessage(error));
    }
  };

  return {
    annotations: { openWorldHint: false, readOnlyHint: spec.write !== true },
    description:
      permissions.length > 0
        ? `${spec.description} Requires ${listOr(permissions)}.`
        : spec.description,
    execute,
    inputSchema: spec.input,
    name: spec.name,
    run: async (user, input) => outcomeResult(await execute(user, input)),
  } satisfies McpTool;
};

export const registerTools = (server: McpServer, user: McpUser, tools: readonly McpTool[]) => {
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        annotations: tool.annotations,
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      async (input) => await tool.run(user, input),
    );
  }
};
