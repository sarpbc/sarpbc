import { readFileSync } from "node:fs";
import { z } from "zod";
import { INDEXNOW_KEY_PATTERN } from "@sarpbc/utils";
import { nonBlank } from "../../common/domain/text";

type RawEnv = Record<string, string | undefined>;

const blankAsUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema);

const optionalText = z
  .string()
  .optional()
  .transform((value) => nonBlank(value));

const urlSchema = z.url();

const nodeEnvSchema = z.enum(["development", "production", "test"]).default("development");

const databaseSchema = z.object({
  DB_HOST: blankAsUndefined(z.string().default("localhost")),
  DB_NAME: blankAsUndefined(z.string().default("sarpbc")),
  DB_PASSWORD: z.string(),
  DB_PORT: blankAsUndefined(z.coerce.number().int().positive().default(5433)),
  DB_USER: blankAsUndefined(z.string().default("sarpbc")),
  NODE_ENV: nodeEnvSchema,
});

const envSchema = databaseSchema.extend({
  ADMIN_URL: urlSchema,
  API_URL: urlSchema,
  BALLCHASING_API_KEY: optionalText,
  BETTER_AUTH_SECRET: z.string().min(32),
  CLOUDFLARE_ACCOUNT_HASH: blankAsUndefined(z.string().optional()),
  CLOUDFLARE_ACCOUNT_ID: blankAsUndefined(z.string().optional()),
  CLOUDFLARE_API_TOKEN: blankAsUndefined(z.string().optional()),
  FRONT_URL: urlSchema,
  GOOGLE_CLIENT_ID: z.string(),
  GOOGLE_CLIENT_SECRET: z.string(),
  INDEXNOW_KEY: z.union([z.literal(""), z.string().regex(INDEXNOW_KEY_PATTERN)]).optional(),
  INTERNAL_API_TOKEN: optionalText.refine(
    (value) => value === undefined || /^[\u0021-\u007E]{16,}$/u.test(value),
    { message: "must be at least 16 visible ASCII characters" },
  ),
  PANDASCORE_API_TOKEN: z.string(),
  PANDASCORE_SYNC_ON_BOOT: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(4001),
  POSTHOG_HOST: blankAsUndefined(z.string().default("https://eu.i.posthog.com")),
  POSTHOG_PROJECT_TOKEN: z.string().optional(),
  R2_ACCESS_KEY_ID: blankAsUndefined(z.string().optional()),
  R2_ACCOUNT_ID: blankAsUndefined(z.string().optional()),
  R2_BUCKET: blankAsUndefined(z.string().default("sarpbc-org")),
  R2_ENDPOINT: blankAsUndefined(z.string().optional()),
  R2_PUBLIC_BASE_URL: blankAsUndefined(z.string().optional()),
  R2_SECRET_ACCESS_KEY: blankAsUndefined(z.string().optional()),
  REDIS_HOST: z.string().min(1).default("redis"),
  REDIS_PASSWORD: blankAsUndefined(z.string().optional()),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REPLAY_WORKER_TOKEN: optionalText.refine(
    (value) => value === undefined || /^[\u0021-\u007E]{32,}$/u.test(value),
    { message: "must be at least 32 visible ASCII characters" },
  ),
  TWITCH_CLIENT_ID: optionalText,
  TWITCH_CLIENT_SECRET: optionalText,
});

const SECRET_FILES = {
  BETTER_AUTH_SECRET: "sarpbc_better_auth_secret",
  CLOUDFLARE_ACCOUNT_HASH: "sarpbc_cloudflare_account_hash",
  CLOUDFLARE_ACCOUNT_ID: "sarpbc_cloudflare_account_id",
  CLOUDFLARE_API_TOKEN: "sarpbc_cloudflare_api_token",
  DB_PASSWORD: "sarpbc_db_password",
  GOOGLE_CLIENT_ID: "sarpbc_google_id",
  GOOGLE_CLIENT_SECRET: "sarpbc_google_secret",
  PANDASCORE_API_TOKEN: "sarpbc_pandascore_token",
  R2_ACCESS_KEY_ID: "sarpbc_r2_access_key_id",
  R2_SECRET_ACCESS_KEY: "sarpbc_r2_secret_access_key",
} as const;

export const readSecret = (env: RawEnv, name: string, file: string) => {
  const value = env[name];

  if (value !== undefined) {
    return value;
  }

  try {
    return readFileSync(`/run/secrets/${file}`, "utf-8").trim();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return value;
    }

    throw error;
  }
};

const withSecrets = (env: RawEnv, files: Readonly<Record<string, string>>) => {
  const secrets = Object.fromEntries(
    Object.entries(files).map(([name, file]) => [name, readSecret(env, name, file)]),
  );

  return { ...env, ...secrets };
};

const parse = <T extends z.ZodType<{ NODE_ENV: string }>>(schema: T, env: RawEnv) => {
  const parsed = schema.safeParse(env);

  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new Error(`Invalid environment: ${message}`);
  }

  return { ...parsed.data, production: parsed.data.NODE_ENV === "production" };
};

export const validateEnv = (env: RawEnv) => parse(envSchema, withSecrets(env, SECRET_FILES));

export const loadEnv = () => validateEnv(process.env);

export const loadDatabaseEnv = () =>
  parse(databaseSchema, withSecrets(process.env, { DB_PASSWORD: SECRET_FILES.DB_PASSWORD }));

export const nodeEnvironment = () => nodeEnvSchema.parse(process.env.NODE_ENV);

export const frontUrl = () => urlSchema.parse(process.env.FRONT_URL);

export const adminUrl = () => urlSchema.parse(process.env.ADMIN_URL);

export type Env = ReturnType<typeof validateEnv>;
