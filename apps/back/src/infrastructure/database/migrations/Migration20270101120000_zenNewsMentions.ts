import { Migration } from "@mikro-orm/migrations";

const OLD_TAG = ':player{slug="zen-aidan-hui"';
const TAG = ':player{slug="zen"';

const replaceTags = (from: string, to: string) =>
  `update "news_article" set "content" = replace("content", '${from}', '${to}'), "content_fr" = replace("content_fr", '${from}', '${to}') where "content" like '%${from}%' or "content_fr" like '%${from}%';`;

export class Migration20270101120000_zenNewsMentions extends Migration {
  override name = "Migration20270101120000_zenNewsMentions";

  override up() {
    this.addSql(replaceTags(OLD_TAG, TAG));
  }

  override down() {
    this.addSql(replaceTags(TAG, OLD_TAG));
  }
}
