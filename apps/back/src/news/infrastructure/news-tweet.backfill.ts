import { Injectable } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import { MikroORM, RequestContext } from "@mikro-orm/core";
import { log } from "evlog";
import { mapSequentially } from "../../common/application/sequentially";
import { TweetEmbedService } from "../application/tweet-embed.service";
import { NewsArticle } from "./persistence/news-article.entity";

@Injectable()
export class NewsTweetBackfill implements OnApplicationBootstrap {
  constructor(
    private readonly orm: MikroORM,
    private readonly tweets: TweetEmbedService,
  ) {}

  onApplicationBootstrap() {
    void RequestContext.create(this.orm.em, async () => {
      await this.run();
    });
  }

  private async run() {
    try {
      const articles = await this.orm.em.find(
        NewsArticle,
        {},
        { fields: ["slug", "content", "contentFr"] },
      );

      await mapSequentially(articles, async ({ slug, content, contentFr }) => {
        try {
          await this.tweets.captureContent([content, contentFr]);
        } catch (error) {
          log.warn({
            component: NewsTweetBackfill.name,
            error: error instanceof Error ? error.message : String(error),
            slug,
          });
        }
      });
    } catch (error) {
      log.error({
        component: NewsTweetBackfill.name,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }
}
