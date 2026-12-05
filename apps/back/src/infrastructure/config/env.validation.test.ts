import { describe, expect, it } from "vitest";
import { readSecret, validateEnv as validate } from "./env.validation";

const requiredEnv = {
  ADMIN_URL: "http://localhost:4002",
  API_URL: "http://localhost:4001",
  BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef",
  DB_PASSWORD: "db",
  FRONT_URL: "http://localhost:4000",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  PANDASCORE_API_TOKEN: "panda",
};

const validateEnv = (overrides: Record<string, string | undefined> = {}) =>
  validate({ ...requiredEnv, ...overrides });

const failureOf = (overrides: Record<string, string | undefined>) => {
  try {
    validateEnv(overrides);
  } catch (error) {
    return String(error);
  }

  throw new Error("Expected the environment to be rejected");
};

describe("validateEnv", () => {
  it("applies defaults for optional services", () => {
    const env = validateEnv();
    expect(env.PORT).toBe(4001);
    expect(env.REDIS_HOST).toBe("redis");
    expect(env.REDIS_PORT).toBe(6379);
  });

  it("applies the shared defaults", () => {
    const env = validateEnv();
    expect(env.POSTHOG_HOST).toBe("https://eu.i.posthog.com");
    expect(env.R2_BUCKET).toBe("sarpbc-org");
    expect(env.DB_PORT).toBe(5433);
    expect(env.production).toBe(false);
  });

  it("fails when a required secret is missing", () => {
    expect(() => validate({ ...requiredEnv, BETTER_AUTH_SECRET: undefined })).toThrow(
      /BETTER_AUTH_SECRET/u,
    );
  });

  it("reads an absent secret file as missing", () => {
    expect(readSecret({}, "BETTER_AUTH_SECRET", "sarpbc_missing_secret")).toBeUndefined();
    expect(
      readSecret({ BETTER_AUTH_SECRET: "value" }, "BETTER_AUTH_SECRET", "sarpbc_missing_secret"),
    ).toBe("value");
  });

  it("rejects an invalid PORT", () => {
    expect(() => validateEnv({ PORT: "nope" })).toThrow(/Invalid environment/u);
  });

  it("accepts an absent or empty IndexNow key without enabling submissions", () => {
    expect(validateEnv().INDEXNOW_KEY).toBeUndefined();
    expect(validateEnv({ INDEXNOW_KEY: "" }).INDEXNOW_KEY).toBe("");
  });

  it("treats a blank internal API token as unset", () => {
    expect(validateEnv().INTERNAL_API_TOKEN).toBeUndefined();
    expect(validateEnv({ INTERNAL_API_TOKEN: "" }).INTERNAL_API_TOKEN).toBeUndefined();
    expect(validateEnv({ INTERNAL_API_TOKEN: "   " }).INTERNAL_API_TOKEN).toBeUndefined();
  });

  it("treats absent or blank Twitch credentials as unset", () => {
    const absent = validateEnv();
    expect(absent.TWITCH_CLIENT_ID).toBeUndefined();
    expect(absent.TWITCH_CLIENT_SECRET).toBeUndefined();
    const blank = validateEnv({ TWITCH_CLIENT_ID: "", TWITCH_CLIENT_SECRET: "  " });
    expect(blank.TWITCH_CLIENT_ID).toBeUndefined();
    expect(blank.TWITCH_CLIENT_SECRET).toBeUndefined();
  });

  it("accepts a long internal API token", () => {
    expect(validateEnv({ INTERNAL_API_TOKEN: "internal-api-token-value" }).INTERNAL_API_TOKEN).toBe(
      "internal-api-token-value",
    );
  });

  it("rejects a short internal API token without including its value in the error", () => {
    const invalid = "short-token";
    const failure = failureOf({ INTERNAL_API_TOKEN: invalid });

    expect(failure).toMatch(/INTERNAL_API_TOKEN/u);
    expect(failure).not.toContain(invalid);
  });

  it("rejects malformed IndexNow credentials without including their value in the error", () => {
    const invalid = "invalid/indexnow/credential";
    const failure = failureOf({ INDEXNOW_KEY: invalid });

    expect(failure).toMatch(/INDEXNOW_KEY/u);
    expect(failure).not.toContain(invalid);
  });
});
