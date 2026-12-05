import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createLocalJWKSet, errors, jwtVerify } from "jose";
import type { JSONWebKeySet, JWTPayload, JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { BETTER_AUTH, MCP_SCOPE, mcpOAuthUrls } from "../../../auth/infrastructure/better-auth";
import type { BetterAuth } from "../../../auth/infrastructure/better-auth";

const KEYS_MAX_AGE_MS = 10 * 60_000;
const BEARER = /^Bearer\s+(?<token>\S+)$/iu;

const accessClaims = z.object({
  azp: z.string(),
  scope: z.string().default(""),
  sub: z.string(),
});

export type McpTokenCheck =
  | { status: "valid"; userId: string; clientId: string }
  | { status: "invalid" }
  | { status: "insufficient_scope" };

export const bearerToken = (header: string | undefined) =>
  BEARER.exec(header ?? "")?.groups?.token ?? null;

@Injectable()
export class McpAccessTokenVerifier {
  private keys: { getKey: JWTVerifyGetKey; loadedAt: number } | null = null;
  private readonly urls: ReturnType<typeof mcpOAuthUrls>;

  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
    config: ConfigService,
  ) {
    this.urls = mcpOAuthUrls(config.getOrThrow<string>("api_url"));
  }

  /** Accepts a token only while the client keeps the user's consent, so disconnecting revokes it. */
  async check(token: string) {
    const claims = accessClaims.safeParse(await this.verify(token));

    if (!claims.success) {
      return { status: "invalid" } satisfies McpTokenCheck;
    }

    const { azp: clientId, scope, sub: userId } = claims.data;

    if (!scope.split(" ").includes(MCP_SCOPE)) {
      return { status: "insufficient_scope" } satisfies McpTokenCheck;
    }

    const { adapter } = await this.auth.$context;

    const consent = await adapter.findOne({
      model: "oauthConsent",
      where: [
        { field: "clientId", value: clientId },
        { field: "userId", value: userId },
      ],
    });

    return (
      consent === null ? { status: "invalid" } : { clientId, status: "valid", userId }
    ) satisfies McpTokenCheck;
  }

  private async verify(token: string): Promise<JWTPayload | null> {
    const options = { audience: this.urls.resource, issuer: this.urls.issuer };

    try {
      const verified = await jwtVerify(token, await this.getKey(false), options);

      return verified.payload;
    } catch (error) {
      if (!(error instanceof errors.JWKSNoMatchingKey)) {
        return null;
      }
    }

    try {
      const verified = await jwtVerify(token, await this.getKey(true), options);

      return verified.payload;
    } catch {
      return null;
    }
  }

  private async getKey(reload: boolean) {
    if (!reload && this.keys !== null && Date.now() - this.keys.loadedAt < KEYS_MAX_AGE_MS) {
      return this.keys.getKey;
    }

    const jwks: JSONWebKeySet = await this.auth.api.getJwks();
    this.keys = { getKey: createLocalJWKSet(jwks), loadedAt: Date.now() };

    return this.keys.getKey;
  }
}
