import { betterAuth } from "better-auth";
import type { Pool } from "pg";
import { comparePasswordHash, hashPassword } from "./password";

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_REFRESH_SECONDS = 24 * 60 * 60;

export const AUTH_BASE_PATH = "/api/auth";

export interface AuthCookieConfig {
  secure: boolean;
  domain: string | undefined;
}

export interface BetterAuthSettings {
  apiUrl: string;
  secret: string;
  trustedOrigins: string[];
  google: { clientId: string; clientSecret: string };
  cookieDomain: string | undefined;
  secureCookies: boolean;
}

export const createBetterAuth = (database: Pool, settings: BetterAuthSettings) =>
  betterAuth({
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

export type BetterAuth = ReturnType<typeof createBetterAuth>;

export interface SessionReader {
  api: {
    getSession: (input: {
      headers: Headers;
    }) => Promise<{ user: { id: string; email: string } } | null>;
  };
}

export const BETTER_AUTH = Symbol("BetterAuth");
