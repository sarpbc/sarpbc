import { Injectable } from "@nestjs/common";
import { HealthIndicatorService } from "@nestjs/terminus";
import { RedisService } from "../redis/redis.service";
import { pingCheck } from "./ping-check";

@Injectable()
export class RedisHealthIndicator {
  constructor(
    private readonly redis: RedisService,
    private readonly indicators: HealthIndicatorService,
  ) {}

  async pingCheck(key: string) {
    return await pingCheck(this.indicators, key, "Redis ping timed out", async () =>
      (await this.redis.ping()) === "PONG" ? null : "Unexpected ping response",
    );
  }
}
