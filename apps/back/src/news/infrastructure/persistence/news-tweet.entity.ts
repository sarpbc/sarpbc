import { defineEntity, p } from "@mikro-orm/core";
import type { TweetEmbed } from "@sarpbc/utils";

export class NewsTweet {
  declare id: string;
  declare embed: TweetEmbed;
  createdAt = new Date();
}

export const NewsTweetSchema = defineEntity({
  class: NewsTweet,
  properties: {
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    embed: p.json().$type<TweetEmbed>(),
    id: p.text().primary(),
  },
});
