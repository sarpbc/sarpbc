import { Injectable } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MikroORM } from "@mikro-orm/core";
import { CreateRequestContext } from "@mikro-orm/decorators/legacy";
import { AirRiddleService } from "../application/airriddle.service";

export const RIDDLE_TIME_ZONE = "Europe/Berlin";

@Injectable()
export class AirRiddleJob {
  constructor(
    private readonly service: AirRiddleService,
    // oxlint-disable-next-line no-unused-private-class-members -- read by @CreateRequestContext
    private readonly orm: MikroORM,
  ) {}
  @Cron("0 0 * * *", { timeZone: RIDDLE_TIME_ZONE })
  @CreateRequestContext()
  async createAirRiddle() {
    await this.service.createAirRiddle();
  }
}
