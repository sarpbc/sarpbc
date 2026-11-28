import { Migration } from "@mikro-orm/migrations";

export class Migration20261128185219_addNewsPublishedAt extends Migration {
  override name = "Migration20261128185219_addNewsPublishedAt";

  override up() {
    this.addSql(`alter table "news_article" add "published_at" timestamptz null;`);
    this.addSql(`update "news_article" set "published_at" = "created_at" where not "is_draft";`);
  }

  override down() {
    this.addSql(`alter table "news_article" drop column "published_at";`);
  }
}
