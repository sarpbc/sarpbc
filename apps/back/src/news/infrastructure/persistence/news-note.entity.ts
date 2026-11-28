import { defineEntity, p } from "@mikro-orm/core";
import { NEWS_NOTE_LOCALES } from "@sarpbc/types";
import type { NewsNoteLocale } from "@sarpbc/types";
import { User } from "../../../user/infrastructure/user-persistence";
import { NewsArticle } from "./news-article.entity";

export class NewsNote {
  declare id: string;
  declare article: NewsArticle;
  declare author: User;
  declare locale: NewsNoteLocale;
  declare quote: string;
  declare body: string;
  createdAt = new Date();
  resolvedAt: Date | null = null;
}

export const NewsNoteSchema = defineEntity({
  class: NewsNote,
  indexes: [{ properties: ["article"] }],
  properties: {
    article: p.manyToOne(NewsArticle).deleteRule("cascade"),
    author: p.manyToOne(User),
    body: p.text(),
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    id: p.uuid().primary().defaultRaw("gen_random_uuid()"),
    locale: p.enum([...NEWS_NOTE_LOCALES]).columnType("text"),
    quote: p.text(),
    resolvedAt: p.datetime().type("timestamptz").nullable(),
  },
});
