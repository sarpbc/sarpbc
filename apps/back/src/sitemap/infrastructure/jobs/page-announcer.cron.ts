import { Injectable } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MikroORM } from "@mikro-orm/postgresql";
import { CreateRequestContext } from "@mikro-orm/decorators/legacy";
import { log } from "evlog";
import { IndexNowService } from "../../../infrastructure/indexnow/indexnow.service";
import { PageAnnouncerService } from "../../application/page-announcer.service";

// WARNING: runs two minutes after each competition sync, which starts on the five-minute marks.
const AFTER_EACH_SYNC = "0 2-59/5 * * * *";

@Injectable()
export class PageAnnouncerCron {
  constructor(
    // oxlint-disable-next-line no-unused-private-class-members -- read by @CreateRequestContext
    private readonly orm: MikroORM,
    private readonly announcer: PageAnnouncerService,
    private readonly indexNow: IndexNowService,
  ) {}

  @Cron(AFTER_EACH_SYNC)
  @CreateRequestContext()
  async announceChangedPages() {
    if (!this.indexNow.enabled) {
      return;
    }

    try {
      await this.announcer.run(new Date());
    } catch (error) {
      log.error({
        component: PageAnnouncerCron.name,
        error: error instanceof Error ? error : new Error(String(error)),
        message: "Page announcement failed",
      });
    }
  }
}
