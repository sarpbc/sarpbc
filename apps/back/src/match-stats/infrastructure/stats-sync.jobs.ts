import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { Cron } from "@nestjs/schedule";
import { MikroORM, RequestContext } from "@mikro-orm/core";
import { CreateRequestContext } from "@mikro-orm/decorators/legacy";
import { log } from "evlog";
import { MATCH_DECIDED } from "../../tournament/domain/match-decided";
import type { MatchDecided } from "../../tournament/domain/match-decided";
import { StatsImportService } from "../application/stats-import.service";

@Injectable()
export class StatsSyncJobs {
  constructor(
    private readonly imports: StatsImportService,
    private readonly orm: MikroORM,
  ) {}

  @OnEvent(MATCH_DECIDED)
  async onMatchDecided(event: MatchDecided) {
    try {
      await RequestContext.create(this.orm.em, async () => {
        await this.imports.syncMatch(event.matchId);
      });
    } catch (error) {
      log.error({
        component: StatsSyncJobs.name,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }

  @Cron("*/15 * * * *")
  @CreateRequestContext()
  async syncAwaiting() {
    try {
      await this.imports.syncAwaiting();
    } catch (error) {
      log.error({
        component: StatsSyncJobs.name,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }
}
