import { Injectable } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { HealthIndicatorService } from "@nestjs/terminus";
import { pingCheck } from "./ping-check";

@Injectable()
export class PostgresHealthIndicator {
  constructor(
    private readonly em: EntityManager,
    private readonly indicators: HealthIndicatorService,
  ) {}

  async pingCheck(key: string) {
    return await pingCheck(this.indicators, key, "Postgres ping timed out", async () => {
      await this.em.getConnection().execute("SELECT 1");

      return null;
    });
  }
}
