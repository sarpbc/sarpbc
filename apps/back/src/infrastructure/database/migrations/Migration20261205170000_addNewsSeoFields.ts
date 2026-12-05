import { Migration } from "@mikro-orm/migrations";

export class Migration20261205170000_addNewsSeoFields extends Migration {
  override name = "Migration20261205170000_addNewsSeoFields";

  override up() {
    this.addSql(
      `alter table "news_article" add "seo_title" varchar(255) null, add "seo_description" varchar(255) null, add "seo_title_fr" varchar(255) null, add "seo_description_fr" varchar(255) null;`,
    );
  }

  override down() {
    this.addSql(
      `alter table "news_article" drop column "seo_title", drop column "seo_description", drop column "seo_title_fr", drop column "seo_description_fr";`,
    );
  }
}
