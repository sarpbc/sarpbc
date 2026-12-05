import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Request } from "./support.mts";

const REDIRECT_URI = "http://127.0.0.1:33418/callback";

const fromAdmin = { origin: "http://127.0.0.1:4002" };

const registeredClient = z.object({ client_id: z.string() });

const oauthRedirect = z.object({ redirect: z.literal(true), url: z.string() });

const issuedTokens = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  scope: z.string(),
});

/** Registers an MCP client and runs the authorization code flow for the signed-in user. */
export const issueMcpToken = async (request: Request, cookie: string, clientName: string) => {
  const registration = await request(
    "POST",
    "/auth/oauth2/register",
    {
      client_name: clientName,
      grant_types: ["authorization_code", "refresh_token"],
      redirect_uris: [REDIRECT_URI],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    undefined,
    201,
  );

  const clientId = registration.json(registeredClient).client_id;

  const verifier = randomBytes(32).toString("base64url");

  const authorize = new URLSearchParams({
    client_id: clientId,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    state: "integration",
  });

  const authorization = await request(
    "GET",
    `/auth/oauth2/authorize?${authorize.toString()}`,
    undefined,
    cookie,
    200,
    { accept: "application/json" },
  );

  const consentPage = new URL(authorization.json(oauthRedirect).url);

  assert.equal(consentPage.pathname, "/oauth/consent");
  assert.equal(consentPage.searchParams.get("scope"), "sarpbc:mcp offline_access");

  const consent = await request(
    "POST",
    "/auth/oauth2/consent",
    { accept: true, oauth_query: consentPage.search.slice(1) },
    cookie,
    200,
    fromAdmin,
  );

  const code = new URL(consent.json(oauthRedirect).url).searchParams.get("code");

  assert.ok(code !== null, "the consent returns an authorization code");

  const token = await request(
    "POST",
    "/auth/oauth2/token",
    new URLSearchParams({
      client_id: clientId,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT_URI,
    }).toString(),
    undefined,
    200,
    { "content-type": "application/x-www-form-urlencoded" },
  );

  const tokens = token.json(issuedTokens);

  assert.equal(tokens.scope, "sarpbc:mcp offline_access");

  return { accessToken: tokens.access_token, clientId, refreshToken: tokens.refresh_token };
};
