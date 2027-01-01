import { Migration } from "@mikro-orm/migrations";

const DOUBLED_SLUGS = [
  "rlcs-eu-season-season-8-2019",
  "rlcs-eu-season-season-9-2020",
  "rlcs-na-season-season-8-2019",
  "rlcs-na-season-season-9-2020",
  "rlcs-sa-season-season-9-2020",
];

const DOUBLED_NAME = "Season season";
const FIXED_NAME = "Season";

const fixedSlug = (slug: string) => slug.replace("season-season", "season");

const renameEvent = (slugs: { from: string; to: string }, names: { from: string; to: string }) =>
  `update "tournament_event" as "e" set "slug" = '${slugs.to}', "name" = replace("e"."name", '${names.from}', '${names.to}') where "e"."slug" = '${slugs.from}' and not exists (select 1 from "tournament_event" as "other" where "other"."slug" = '${slugs.to}');`;

const relinkNews = (from: string, to: string) =>
  `update "news_article" set "content" = replace("content", '/tournaments/${from}', '/tournaments/${to}'), "content_fr" = replace("content_fr", '/tournaments/${from}', '/tournaments/${to}') where "content" like '%/tournaments/${from}%' or "content_fr" like '%/tournaments/${from}%';`;

export class Migration20270101110000_seasonEventSlugs extends Migration {
  override name = "Migration20270101110000_seasonEventSlugs";

  override up() {
    for (const slug of DOUBLED_SLUGS) {
      this.addSql(
        renameEvent({ from: slug, to: fixedSlug(slug) }, { from: DOUBLED_NAME, to: FIXED_NAME }),
      );
      this.addSql(relinkNews(slug, fixedSlug(slug)));
    }
  }

  override down() {
    for (const slug of DOUBLED_SLUGS) {
      this.addSql(relinkNews(fixedSlug(slug), slug));
      this.addSql(
        renameEvent({ from: fixedSlug(slug), to: slug }, { from: FIXED_NAME, to: DOUBLED_NAME }),
      );
    }
  }
}
