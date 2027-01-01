import { Migration } from "@mikro-orm/migrations";

export class Migration20270101100000_newsMentions extends Migration {
  override name = "Migration20270101100000_newsMentions";

  override up(): void | Promise<void> {
    this.addSql(
      `create table "news_mention" ("article_id" uuid not null, "kind" text not null, "slug" text not null, primary key ("article_id", "kind", "slug"));`,
    );

    this.addSql(`create index "news_mention_kind_slug_index" on "news_mention" ("kind", "slug");`);

    this.addSql(
      `alter table "news_mention" add constraint "news_mention_article_id_foreign" foreign key ("article_id") references "news_article" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "news_mention" add constraint "news_mention_kind_check" check ("kind" in ('player', 'team', 'tournament'));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "news_mention" cascade;`);
  }
}
