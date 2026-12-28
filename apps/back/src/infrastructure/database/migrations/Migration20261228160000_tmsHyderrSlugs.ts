import { Migration } from "@mikro-orm/migrations";

const TMS_ID = "95c106b5-69c2-4e1f-99d0-312839bdf0c5";
const HYDERR_ID = "b2f10b32-4869-49d3-82dc-cd1f9cfa8301";

const TMS_TAG = ':player{slug="hyderr" label="tms"}';
const TMS_TAG_FIXED = ':player{slug="tms" label="tms"}';
const HYDERR_TAG = ':player{slug="hyder" label="Hyderr"}';
const HYDERR_TAG_FIXED = ':player{slug="hyderr" label="Hyderr"}';

const replaceTags = (from: string, to: string) =>
  `update "news_article" set "content" = replace("content", '${from}', '${to}'), "content_fr" = replace("content_fr", '${from}', '${to}') where "content" like '%${from}%' or "content_fr" like '%${from}%';`;

const renamePlayer = (id: string, from: string, to: string) =>
  `update "player" as "p" set "slug" = '${to}' where "p"."id" = '${id}' and "p"."slug" = '${from}' and not exists (select 1 from "player" as "other" where "other"."slug" = '${to}' and "other"."id" <> "p"."id");`;

export class Migration20261228160000_tmsHyderrSlugs extends Migration {
  override name = "Migration20261228160000_tmsHyderrSlugs";

  override up() {
    this.addSql(renamePlayer(TMS_ID, "hyderr", "tms"));
    this.addSql(renamePlayer(HYDERR_ID, "hyder", "hyderr"));
    this.addSql(replaceTags(TMS_TAG, TMS_TAG_FIXED));
    this.addSql(replaceTags(HYDERR_TAG, HYDERR_TAG_FIXED));
  }

  override down() {
    this.addSql(replaceTags(HYDERR_TAG_FIXED, HYDERR_TAG));
    this.addSql(replaceTags(TMS_TAG_FIXED, TMS_TAG));
    this.addSql(renamePlayer(HYDERR_ID, "hyderr", "hyder"));
    this.addSql(renamePlayer(TMS_ID, "tms", "hyderr"));
  }
}
