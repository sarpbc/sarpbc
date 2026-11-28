import { Migration } from "@mikro-orm/migrations";

export class Migration20261128170632_addNewsNote extends Migration {
  override name = "Migration20261128170632_addNewsNote";

  override up() {
    this.addSql(
      `create table "news_note" ("id" uuid not null default gen_random_uuid(), "article_id" uuid not null, "author_id" uuid not null, "body" text not null, "created_at" timestamptz not null default now(), "locale" text not null, "quote" text not null, "resolved_at" timestamptz null, primary key ("id"));`,
    );
    this.addSql(`create index "news_note_article_id_index" on "news_note" ("article_id");`);

    this.addSql(
      `alter table "news_note" add constraint "news_note_article_id_foreign" foreign key ("article_id") references "news_article" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "news_note" add constraint "news_note_author_id_foreign" foreign key ("author_id") references "user" ("id") on update cascade;`,
    );
    this.addSql(
      `alter table "news_note" add constraint "news_note_locale_check" check ("locale" in ('en', 'fr'));`,
    );
  }

  override down() {
    this.addSql(`drop table if exists "news_note" cascade;`);
  }
}
