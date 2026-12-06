import { Migration } from "@mikro-orm/migrations";

export class Migration20261206134031_pandascoreExclusions extends Migration {
  override name = "Migration20261206134031_pandascoreExclusions";

  override up() {
    this.addSql(
      `create table "pandascore_exclusion" ("kind" varchar(255) not null, "pandascore_id" int not null, "created_at" timestamptz not null default now(), "excluded_by_id" uuid null, "name" text not null, primary key ("kind", "pandascore_id"));`,
    );

    this.addSql(
      `alter table "pandascore_exclusion" add constraint "pandascore_exclusion_excluded_by_id_foreign" foreign key ("excluded_by_id") references "user" ("id") on update cascade on delete set null;`,
    );
  }

  override down() {
    this.addSql(`drop table if exists "pandascore_exclusion" cascade;`);
  }
}
