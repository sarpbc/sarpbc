import { Injectable } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import { RequestContext } from "@mikro-orm/core";
import { EntityManager } from "@mikro-orm/postgresql";
import { log } from "evlog";
import { mapSequentially } from "../../common/application/sequentially";
import { NewsArticle } from "./persistence/news-article.entity";
import { MikroNewsMentionIndex } from "./persistence/news-mention.index";

@Injectable()
export class NewsMentionBackfill implements OnApplicationBootstrap {
  constructor(private readonly em: EntityManager) {}

  onApplicationBootstrap() {
    void RequestContext.create(this.em, async () => {
      await this.run();
    });
  }

  private async run() {
    try {
      await this.em.transactional(async (tx) => {
        const index = new MikroNewsMentionIndex(tx);
        const articles = await tx.find(NewsArticle, {}, { fields: ["content", "contentFr"] });

        await mapSequentially(articles, async ({ id, content, contentFr }) => {
          await index.reindex(id, [content, contentFr]);
        });
      });
    } catch (error) {
      log.error({
        component: NewsMentionBackfill.name,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    }
  }
}
