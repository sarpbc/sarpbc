import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import type { Pool } from "pg";
import { mcpOAuth } from "./oauth/mcp-oauth.plugin";
import { isRegisteredStandIn } from "./oauth/oauth-client-registration";
import { comparePasswordHash, hashPassword } from "./password";

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_REFRESH_SECONDS = 24 * 60 * 60;

export const AUTH_BASE_PATH = "/auth";
export const MCP_SCOPE = "sarpbc:mcp";
export const MCP_SCOPES_SUPPORTED = [MCP_SCOPE, "offline_access"];

/** The OAuth issuer and the MCP resource it signs access tokens for. */
export const mcpOAuthUrls = (apiUrl: string) => {
  const origin = apiUrl.replace(/\/$/u, "");

  return { issuer: `${origin}${AUTH_BASE_PATH}`, resource: `${origin}/mcp` };
};

const toColumnName = (name: string) =>
  name.replaceAll(/(?<lower>[a-z])(?<upper>[A-Z])/gu, "$<lower>_$<upper>").toLowerCase();

const snakeCaseSchema = (schema: Record<string, { fields: object }>) =>
  Object.fromEntries(
    Object.entries(schema).map(([model, { fields }]) => [
      model,
      {
        fields: Object.fromEntries(
          Object.keys(fields).map((field) => [field, toColumnName(field)]),
        ),
        modelName: toColumnName(model),
      },
    ]),
  );

const oauthProviderOptions = (adminUrl: string) =>
  ({
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    consentPage: `${adminUrl}/oauth/consent`,
    enforcePerClientResources: false,
    loginPage: `${adminUrl}/login`,
    scopes: ["openid", "profile", "email", ...MCP_SCOPES_SUPPORTED],
    validateRedirectUri: (uri: string, registeredUris: readonly string[], matches: boolean) =>
      matches || isRegisteredStandIn(uri, registeredUris),
  }) satisfies Parameters<typeof oauthProvider>[0];

export interface AuthCookieConfig {
  secure: boolean;
  domain: string | undefined;
}

export interface BetterAuthSettings {
  apiUrl: string;
  adminUrl: string;
  secret: string;
  trustedOrigins: string[];
  google: { clientId: string; clientSecret: string };
  cookieDomain: string | undefined;
  secureCookies: boolean;
}

export const createBetterAuth = (database: Pool, settings: BetterAuthSettings) => {
  const { issuer, resource } = mcpOAuthUrls(settings.apiUrl);
  const oauthOptions = oauthProviderOptions(settings.adminUrl);

  return betterAuth({
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"] },
      fields: {
        accessToken: "access_token",
        accessTokenExpiresAt: "access_token_expires_at",
        accountId: "account_id",
        createdAt: "created_at",
        idToken: "id_token",
        providerId: "provider_id",
        refreshToken: "refresh_token",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        updatedAt: "updated_at",
        userId: "user_id",
      },
    },
    advanced: {
      cookiePrefix: "sarpbc",
      crossSubDomainCookies:
        settings.cookieDomain === undefined
          ? undefined
          : { domain: settings.cookieDomain, enabled: true },
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
      useSecureCookies: settings.secureCookies,
    },
    appName: "sarpbc.org",
    basePath: AUTH_BASE_PATH,
    baseURL: settings.apiUrl,
    database,
    emailAndPassword: {
      enabled: true,
      maxPasswordLength: 100,
      minPasswordLength: 8,
      password: {
        hash: hashPassword,
        verify: async ({ hash, password }) => await comparePasswordHash(password, hash),
      },
    },
    plugins: [
      jwt({
        disableSettingJwtHeader: true,
        jwt: { issuer },
        schema: snakeCaseSchema(jwt().schema),
      }),
      oauthProvider({
        ...oauthOptions,
        schema: snakeCaseSchema(oauthProvider(oauthOptions).schema),
      }),
      mcpOAuth({ defaultScope: MCP_SCOPES_SUPPORTED.join(" "), resource }),
    ],
    rateLimit: {
      customRules: {
        "/sign-in/email": { max: 5, window: 60 },
        "/sign-up/email": { max: 5, window: 60 },
      },
      enabled: true,
    },
    secret: settings.secret,
    session: {
      expiresIn: SESSION_TTL_SECONDS,
      fields: {
        createdAt: "created_at",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        updatedAt: "updated_at",
        userAgent: "user_agent",
        userId: "user_id",
      },
      updateAge: SESSION_REFRESH_SECONDS,
    },
    socialProviders: {
      google: {
        clientId: settings.google.clientId,
        clientSecret: settings.google.clientSecret,
        prompt: "select_account",
      },
    },
    telemetry: { enabled: false },
    trustedOrigins: settings.trustedOrigins,
    user: {
      fields: {
        createdAt: "created_at",
        emailVerified: "email_verified",
        image: "avatar_url",
        name: "user_name",
        updatedAt: "updated_at",
      },
    },
    verification: {
      fields: { createdAt: "created_at", expiresAt: "expires_at", updatedAt: "updated_at" },
    },
  });
};

export type BetterAuth = ReturnType<typeof createBetterAuth>;

export interface SessionReader {
  api: {
    getSession: (input: {
      headers: Headers;
    }) => Promise<{ user: { id: string; email: string } } | null>;
  };
}

export const BETTER_AUTH = Symbol("BetterAuth");
