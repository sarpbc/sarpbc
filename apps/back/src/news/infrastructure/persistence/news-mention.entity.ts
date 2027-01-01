import { defineEntity, p } from "@mikro-orm/core";
import { NEWS_MENTION_KINDS } from "@sarpbc/utils";
import type { NewsMentionKind } from "@sarpbc/utils";
import { NewsArticle } from "./news-article.entity";

export class NewsMention {
  declare article: NewsArticle;
  declare kind: NewsMentionKind;
  declare slug: string;
}

export const NewsMentionSchema = defineEntity({
  class: NewsMention,
  indexes: [{ properties: ["kind", "slug"] }],
  properties: {
    article: p.manyToOne(NewsArticle).primary().deleteRule("cascade"),
    kind: p
      .enum([...NEWS_MENTION_KINDS])
      .columnType("text")
      .primary(),
    slug: p.text().primary(),
  },
});
