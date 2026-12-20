import { Migration } from "@mikro-orm/migrations";

export class Migration20261220120000_newsTweets extends Migration {
  override name = "Migration20261220120000_newsTweets";

  override up(): void | Promise<void> {
    this.addSql(
      `create table "news_tweet" ("id" text not null, "embed" jsonb not null, "created_at" timestamptz not null default now(), primary key ("id"));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "news_tweet" cascade;`);
  }
}
