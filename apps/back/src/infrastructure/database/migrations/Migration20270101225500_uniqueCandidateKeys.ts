import { Migration } from "@mikro-orm/migrations";

const ROSTER_TABLES = ["player", "team"];

const renameSharedSlugs = (table: string) => `
  update "${table}" t
  set "slug" = t."slug" || '-' || left(t."id"::text, 8)
  from (
    select "id", row_number() over (
      partition by "slug"
      order by ("merged_into_id" is not null), ("pandascore_id" is null), "id"
    ) as "position"
    from "${table}"
  ) ranked
  where ranked."id" = t."id" and ranked."position" > 1;
`;

const deleteLaterDuplicates = (table: string, columns: string[]) => `
  delete from "${table}" a
  using "${table}" b
  where ${columns.map((column) => `a."${column}" = b."${column}"`).join(" and ")}
    and (a."created_at" > b."created_at" or (a."created_at" = b."created_at" and a."id" > b."id"));
`;

export class Migration20270101225500_uniqueCandidateKeys extends Migration {
  override name = "Migration20270101225500_uniqueCandidateKeys";

  override up() {
    for (const table of ROSTER_TABLES) {
      this.addSql(renameSharedSlugs(table));
      this.addSql(`drop index "${table}_slug_index";`);
      this.addSql(`alter table "${table}" add constraint "${table}_slug_unique" unique ("slug");`);
    }

    this.addSql(`
      update "team" t
      set "pandascore_id" = null
      where t."merged_into_id" is not null
        and exists (
          select 1 from "team" o
          where o."pandascore_id" = t."pandascore_id" and o."id" <> t."id" and o."merged_into_id" is null
        );
    `);
    this.addSql(
      `alter table "team" add constraint "team_pandascore_id_unique" unique ("pandascore_id");`,
    );

    this.addSql(deleteLaterDuplicates("reply_report", ["reply_id", "reporter_id"]));
    this.addSql(`drop index "reply_report_reply_id_reporter_id_index";`);
    this.addSql(
      `alter table "reply_report" add constraint "reply_report_reply_id_reporter_id_unique" unique ("reply_id", "reporter_id");`,
    );

    this.addSql(deleteLaterDuplicates("post_translation", ["post_id", "locale"]));
    this.addSql(
      `alter table "post_translation" add constraint "post_translation_post_id_locale_unique" unique ("post_id", "locale");`,
    );

    this.addSql(deleteLaterDuplicates("image", ["image_id"]));
    this.addSql(`alter table "image" add constraint "image_image_id_unique" unique ("image_id");`);
  }

  override down() {
    this.addSql(`alter table "image" drop constraint "image_image_id_unique";`);
    this.addSql(
      `alter table "post_translation" drop constraint "post_translation_post_id_locale_unique";`,
    );
    this.addSql(
      `alter table "reply_report" drop constraint "reply_report_reply_id_reporter_id_unique";`,
    );
    this.addSql(
      `create index "reply_report_reply_id_reporter_id_index" on "reply_report" ("reply_id", "reporter_id");`,
    );
    this.addSql(`alter table "team" drop constraint "team_pandascore_id_unique";`);

    for (const table of ROSTER_TABLES) {
      this.addSql(`alter table "${table}" drop constraint "${table}_slug_unique";`);
      this.addSql(`create index "${table}_slug_index" on "${table}" ("slug");`);
    }
  }
}
