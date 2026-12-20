import type { EntityManager } from "@mikro-orm/postgresql";
import type { TweetEmbed } from "@sarpbc/utils";
import type { TweetEmbedStore } from "../../application/tweet-embed.service";
import { NewsTweet } from "./news-tweet.entity";

export class MikroNewsTweetStore implements TweetEmbedStore {
  constructor(private readonly em: EntityManager) {}

  async find(id: string) {
    const row = await this.em.findOne(NewsTweet, { id }, { disableIdentityMap: true });

    return row?.embed ?? null;
  }

  async save(embed: TweetEmbed) {
    await this.em.upsert(
      NewsTweet,
      { embed, id: embed.id },
      { onConflictAction: "ignore", onConflictFields: ["id"] },
    );
  }
}
