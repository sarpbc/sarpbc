import { Migration } from "@mikro-orm/migrations";

export class Migration20261209220228_eventStatsGroups extends Migration {
  override name = "Migration20261209220228_eventStatsGroups";

  override up() {
    this.addSql(
      `create table "event_ballchasing_group" ("id" uuid not null default gen_random_uuid(), "event_id" varchar(255) not null, "group_id" text not null, "updated_at" timestamptz not null default now(), primary key ("id"));`,
    );
    this.addSql(
      `alter table "event_ballchasing_group" add constraint "event_ballchasing_group_event_id_unique" unique ("event_id");`,
    );
    this.addSql(
      `alter table "event_ballchasing_group" add constraint "event_ballchasing_group_event_id_foreign" foreign key ("event_id") references "tournament_event" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "match_stats_import" drop constraint "match_stats_import_tournament_id_foreign";`,
    );
    this.addSql(`drop index "match_stats_import_tournament_id_created_at_index";`);
    this.addSql(`alter table "match_stats_import" rename column "tournament_id" to "event_id";`);
    this.addSql(
      `update "match_stats_import" "i" set "event_id" = "t"."event_id" from "tournament" "t" where "t"."id" = "i"."event_id";`,
    );
    this.addSql(
      `alter table "match_stats_import" add constraint "match_stats_import_event_id_foreign" foreign key ("event_id") references "tournament_event" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `create index "match_stats_import_event_id_created_at_index" on "match_stats_import" ("event_id", "created_at");`,
    );

    this.addSql(
      `insert into "event_ballchasing_group" ("event_id", "group_id") select distinct on ("event_id") "event_id", "group_id" from "match_stats_import" order by "event_id", "created_at" desc;`,
    );
  }

  override down() {
    this.addSql(`drop table if exists "event_ballchasing_group" cascade;`);
    this.addSql(`delete from "match_stats_import";`);
    this.addSql(
      `alter table "match_stats_import" drop constraint "match_stats_import_event_id_foreign";`,
    );
    this.addSql(`drop index "match_stats_import_event_id_created_at_index";`);
    this.addSql(`alter table "match_stats_import" rename column "event_id" to "tournament_id";`);
    this.addSql(
      `alter table "match_stats_import" add constraint "match_stats_import_tournament_id_foreign" foreign key ("tournament_id") references "tournament" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `create index "match_stats_import_tournament_id_created_at_index" on "match_stats_import" ("tournament_id", "created_at");`,
    );
  }
}
