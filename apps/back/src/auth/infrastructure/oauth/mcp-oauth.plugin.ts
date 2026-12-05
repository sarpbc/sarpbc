import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { z } from "zod";
import { toRequestedRedirectUris, toValidatedRegistration } from "./oauth-client-registration";

const registration = z.looseObject({
  application_type: z.string().optional(),
  redirect_uris: z.array(z.string()),
});

const registeredClient = z.looseObject({ redirect_uris: z.array(z.string()) });

const authorizeQuery = z.looseObject({
  resource: z.string().optional(),
  scope: z.string().optional(),
});

const tokenRequest = z.looseObject({
  grant_type: z.enum(["authorization_code", "refresh_token"]),
  resource: z.string().optional(),
});

interface McpOAuthOptions {
  resource: string;
  defaultScope: string;
}

/**
 * Fills the gaps between MCP clients and Better Auth: private-use redirect schemes, and the
 * `resource` and `scope` parameters that many clients leave out.
 */
export const mcpOAuth = (options: McpOAuthOptions) => {
  const resourceOf = (resource: string | undefined) =>
    resource === undefined || resource === "" || resource.replace(/\/$/u, "") === options.resource
      ? options.resource
      : resource;

  return {
    hooks: {
      after: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const client = registeredClient.safeParse(ctx.context.returned);

            const redirectUris = client.success
              ? toRequestedRedirectUris(client.data.redirect_uris)
              : null;

            // WARNING: an after hook that returns anything but the response replaces it.
            return client.success && redirectUris !== null
              ? await ctx.json({ ...client.data, redirect_uris: redirectUris })
              : ctx.context.returned;
          }),
          matcher: (ctx) => ctx.path === "/oauth2/register",
        },
      ],
      before: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const body = registration.safeParse(ctx.body);

            if (!body.success) {
              return null;
            }

            return { context: { body: toValidatedRegistration(body.data) } };
          }),
          matcher: (ctx) => ctx.path === "/oauth2/register",
        },
        {
          handler: createAuthMiddleware(async (ctx) => {
            const query = authorizeQuery.safeParse(ctx.query);

            if (!query.success) {
              return null;
            }

            return {
              context: {
                query: {
                  ...query.data,
                  resource: resourceOf(query.data.resource),
                  scope: query.data.scope ?? options.defaultScope,
                },
              },
            };
          }),
          matcher: (ctx) => ctx.path === "/oauth2/authorize",
        },
        {
          handler: createAuthMiddleware(async (ctx) => {
            const body = tokenRequest.safeParse(ctx.body);

            if (!body.success) {
              return null;
            }

            return {
              context: { body: { ...body.data, resource: resourceOf(body.data.resource) } },
            };
          }),
          matcher: (ctx) => ctx.path === "/oauth2/token",
        },
      ],
    },
    id: "sarpbc-mcp-oauth",
  } satisfies BetterAuthPlugin;
};
