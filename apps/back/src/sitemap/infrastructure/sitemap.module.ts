import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { UI_LOCALES } from "@sarpbc/utils";
import { IndexNowModule } from "../../infrastructure/indexnow/indexnow.module";
import { IndexNowService } from "../../infrastructure/indexnow/indexnow.service";
import { RedisModule } from "../../infrastructure/redis/redis.module";
import { RedisService } from "../../infrastructure/redis/redis.service";
import { PageAnnouncerService } from "../application/page-announcer.service";
import { SitemapService } from "../application/sitemap.service";
import { SitemapController } from "./http/sitemap.controller";
import { PageAnnouncerCron } from "./jobs/page-announcer.cron";
import { SitemapStore } from "./persistence/sitemap.store";

const ANNOUNCED_KEY = "indexnow:announced";

@Module({
  controllers: [SitemapController],
  imports: [IndexNowModule, RedisModule],
  providers: [
    PageAnnouncerCron,
    {
      inject: [EntityManager],
      provide: SitemapService,
      useFactory: (em: EntityManager) => new SitemapService(new SitemapStore(em)),
    },
    {
      inject: [EntityManager, RedisService, IndexNowService],
      provide: PageAnnouncerService,
      useFactory: (em: EntityManager, redis: RedisService, indexNow: IndexNowService) =>
        new PageAnnouncerService(
          new SitemapStore(em),
          {
            read: async (subjects) => await redis.hashGet(ANNOUNCED_KEY, subjects),
            write: async (signatures) => {
              await redis.hashSet(ANNOUNCED_KEY, signatures);
            },
          },
          { submit: async (paths) => await indexNow.submit(paths, UI_LOCALES) },
        ),
    },
  ],
})
export class SitemapModule {}
