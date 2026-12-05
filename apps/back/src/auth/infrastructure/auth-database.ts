import { Injectable } from "@nestjs/common";
import type { OnApplicationShutdown } from "@nestjs/common";
import { Pool } from "pg";
import { loadDatabaseEnv } from "../../infrastructure/config/env.validation";

const AUTH_POOL_SIZE = 5;

// WARNING: Better Auth needs its own pool; MikroORM's pool parses timestamptz as strings, which breaks session expiry checks.
@Injectable()
export class AuthDatabase implements OnApplicationShutdown {
  readonly pool: Pool;

  constructor() {
    const env = loadDatabaseEnv();

    this.pool = new Pool({
      database: env.DB_NAME,
      host: env.DB_HOST,
      max: AUTH_POOL_SIZE,
      password: env.DB_PASSWORD,
      port: env.DB_PORT,
      user: env.DB_USER,
    });
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
