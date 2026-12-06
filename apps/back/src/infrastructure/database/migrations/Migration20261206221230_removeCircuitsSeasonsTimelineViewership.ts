import { Migration } from "@mikro-orm/migrations";

export class Migration20261206221230_removeCircuitsSeasonsTimelineViewership extends Migration {
  override name = "Migration20261206221230_removeCircuitsSeasonsTimelineViewership";

  override up() {
    this.addSql(`alter table "match" drop column "viewership";`);
    this.addSql(`alter table "tournament_event" drop column "viewership";`);

    this.addSql(
      `delete from "roster_proposal" where "change"->>'kind' in ('award_season_player', 'set_circuit_stage_scale', 'set_event_viewership', 'set_match_viewership');`,
    );

    this.addSql(`alter table "circuit_stage" drop constraint "circuit_stage_circuit_id_foreign";`);
    this.addSql(
      `alter table "circuit_stage_team" drop constraint "circuit_stage_team_stage_id_foreign";`,
    );
    this.addSql(`alter table "season_award" drop constraint "season_award_season_id_foreign";`);
    this.addSql(
      `alter table "season_participant" drop constraint "season_participant_season_id_foreign";`,
    );
    this.addSql(
      `alter table "season_path_entry" drop constraint "season_path_entry_participant_id_foreign";`,
    );

    this.addSql(`drop table if exists "circuit" cascade;`);
    this.addSql(`drop table if exists "circuit_stage" cascade;`);
    this.addSql(`drop table if exists "circuit_stage_team" cascade;`);
    this.addSql(`drop table if exists "season" cascade;`);
    this.addSql(`drop table if exists "season_award" cascade;`);
    this.addSql(`drop table if exists "season_participant" cascade;`);
    this.addSql(`drop table if exists "season_path_entry" cascade;`);
    this.addSql(`drop table if exists "timeline_entry" cascade;`);
  }

  override down() {
    this.addSql(`alter table "match" add column "viewership" jsonb null;`);
    this.addSql(`alter table "tournament_event" add column "viewership" jsonb null;`);

    this.addSql(
      `create table "circuit" ("created_at" timestamptz(6) not null default now(), "description" text null, "id" uuid not null, "name" varchar(255) not null, "qualification_spots" int null, "region" varchar(255) null, "season" int null, "slug" varchar(255) not null, "source_url" text null, "updated_at" timestamptz(6) not null default now(), primary key ("id"));`,
    );
    this.addSql(
      `CREATE UNIQUE INDEX circuit_identity_unique ON public.circuit USING btree (lower((name)::text), season, lower((region)::text)) NULLS NOT DISTINCT;`,
    );
    this.addSql(`alter table "circuit" add constraint "circuit_slug_unique" unique ("slug");`);

    this.addSql(
      `create table "circuit_stage" ("circuit_id" uuid not null, "created_at" timestamptz(6) not null default now(), "id" uuid not null default gen_random_uuid(), "scale" jsonb not null default '[]', "source_url" text not null, "tournament_id" varchar(255) not null, "updated_at" timestamptz(6) not null default now(), "worldwide" boolean not null default false, primary key ("id"));`,
    );
    this.addSql(
      `alter table "circuit_stage" add constraint "circuit_stage_circuit_id_tournament_id_unique" unique ("circuit_id", "tournament_id");`,
    );
    this.addSql(
      `create index "circuit_stage_tournament_id_index" on "circuit_stage" ("tournament_id");`,
    );

    this.addSql(
      `create table "circuit_stage_team" ("id" uuid not null default gen_random_uuid(), "placement" int null, "region_member" boolean not null default false, "stage_id" uuid not null, "team_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "circuit_stage_team" add constraint "circuit_stage_team_stage_id_team_id_unique" unique ("stage_id", "team_id");`,
    );
    this.addSql(
      `create index "circuit_stage_team_team_id_index" on "circuit_stage_team" ("team_id");`,
    );

    this.addSql(
      `create table "season" ("created_at" timestamptz(6) not null default now(), "format_phases" jsonb not null default '[]', "format_summary" text null, "id" uuid not null, "name" varchar(255) not null, "slug" varchar(255) null, "updated_at" timestamptz(6) not null default now(), "winner_team_id" uuid null, primary key ("id"));`,
    );
    this.addSql(`alter table "season" add constraint "season_name_unique" unique ("name");`);
    this.addSql(`alter table "season" add constraint "season_slug_unique" unique ("slug");`);

    this.addSql(
      `create table "season_award" ("award_type" text not null, "created_at" timestamptz(6) not null default now(), "id" uuid not null default gen_random_uuid(), "player_id" uuid not null, "presented_by" varchar(255) null, "region" varchar(255) null, "season_id" uuid not null, "source_url" text not null, primary key ("id"));`,
    );
    this.addSql(`create index "season_award_player_id_index" on "season_award" ("player_id");`);
    this.addSql(
      `alter table "season_award" add constraint "season_award_season_id_award_type_region_unique" unique ("season_id", "award_type", "region");`,
    );

    this.addSql(
      `create table "season_participant" ("created_at" timestamptz(6) not null default now(), "id" uuid not null default gen_random_uuid(), "path_note" text null, "season_id" uuid not null, "team_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "season_participant" add constraint "season_participant_season_id_team_id_unique" unique ("season_id", "team_id");`,
    );
    this.addSql(
      `create index "season_participant_team_id_index" on "season_participant" ("team_id");`,
    );

    this.addSql(
      `create table "season_path_entry" ("created_at" timestamptz(6) not null default now(), "id" uuid not null default gen_random_uuid(), "label" varchar(255) not null, "participant_id" uuid not null, "result" varchar(255) not null, "tournament_id" varchar(255) null, primary key ("id"));`,
    );
    this.addSql(
      `create index "season_path_entry_participant_id_index" on "season_path_entry" ("participant_id");`,
    );
    this.addSql(
      `create index "season_path_entry_tournament_id_index" on "season_path_entry" ("tournament_id");`,
    );

    this.addSql(
      `create table "timeline_entry" ("created_at" timestamptz(6) not null default now(), "date" date not null, "id" uuid not null default gen_random_uuid(), "kind" text not null, "name_en" text not null, "name_fr" text not null, "note_en" text not null, "note_fr" text not null, "source_url" text not null, "updated_at" timestamptz(6) not null default now(), primary key ("id"));`,
    );
    this.addSql(`create index "timeline_entry_date_index" on "timeline_entry" ("date");`);

    this.addSql(
      `alter table "circuit_stage" add constraint "circuit_stage_circuit_id_foreign" foreign key ("circuit_id") references "circuit" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "circuit_stage" add constraint "circuit_stage_tournament_id_foreign" foreign key ("tournament_id") references "tournament" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "circuit_stage_team" add constraint "circuit_stage_team_stage_id_foreign" foreign key ("stage_id") references "circuit_stage" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "circuit_stage_team" add constraint "circuit_stage_team_team_id_foreign" foreign key ("team_id") references "team" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "season" add constraint "season_winner_team_id_foreign" foreign key ("winner_team_id") references "team" ("id") on update cascade on delete set null;`,
    );

    this.addSql(
      `alter table "season_award" add constraint "season_award_player_id_foreign" foreign key ("player_id") references "player" ("id") on update cascade;`,
    );
    this.addSql(
      `alter table "season_award" add constraint "season_award_season_id_foreign" foreign key ("season_id") references "season" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "season_award" add constraint "season_award_award_type_check" check ("award_type" in ('season_mvp', 'regular_season_mvp', 'regional_mvp'));`,
    );

    this.addSql(
      `alter table "season_participant" add constraint "season_participant_season_id_foreign" foreign key ("season_id") references "season" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "season_participant" add constraint "season_participant_team_id_foreign" foreign key ("team_id") references "team" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "season_path_entry" add constraint "season_path_entry_participant_id_foreign" foreign key ("participant_id") references "season_participant" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "season_path_entry" add constraint "season_path_entry_tournament_id_foreign" foreign key ("tournament_id") references "tournament" ("id") on update cascade on delete set null;`,
    );

    this.addSql(
      `alter table "timeline_entry" add constraint "timeline_entry_kind_check" check ("kind" in ('patch', 'format'));`,
    );
  }
}
