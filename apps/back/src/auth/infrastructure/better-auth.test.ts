import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { toConfiguration } from "../../infrastructure/config/configuration";
import { validateEnv } from "../../infrastructure/config/env.validation";
import { createBetterAuth } from "./better-auth";

const config = toConfiguration(
  validateEnv({
    ADMIN_URL: "https://admin.sarpbc.org",
    API_URL: "https://api.sarpbc.org",
    BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef",
    DB_PASSWORD: "db",
    FRONT_URL: "https://sarpbc.org",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    NODE_ENV: "production",
    PANDASCORE_API_TOKEN: "panda",
  }),
);

const pool = new Pool();

const auth = createBetterAuth(pool, {
  adminUrl: config.admin_url,
  apiUrl: config.api_url,
  cookieDomain: config.authCookie.domain,
  google: { clientId: "id", clientSecret: "secret" },
  secret: config.betterAuthSecret,
  secureCookies: config.authCookie.secure,
  trustedOrigins: config.corsOrigins,
  twitch: { clientId: "twitch-id", clientSecret: "twitch-secret" },
});

describe("production Better Auth", () => {
  afterAll(async () => {
    await pool.end();
  });

  it("shares the secure session cookie with every sarpbc.org subdomain", async () => {
    const { authCookies } = await auth.$context;

    expect(authCookies.sessionToken.name).toBe("__Secure-sarpbc.session_token");
    expect(authCookies.sessionToken.attributes).toMatchObject({
      domain: ".sarpbc.org",
      httpOnly: true,
      sameSite: "lax",
      secure: true,
    });
  });

  it("offers Google and Twitch sign-in", async () => {
    const { socialProviders } = await auth.$context;

    expect(socialProviders.map(({ id }) => id)).toStrictEqual(["google", "twitch"]);
  });

  it("trusts the public site, its www alias and the staff app", async () => {
    const { trustedOrigins } = await auth.$context;

    expect(trustedOrigins).toStrictEqual(
      expect.arrayContaining([
        "https://sarpbc.org",
        "https://www.sarpbc.org",
        "https://admin.sarpbc.org",
      ]),
    );
  });
});
