import { Migration } from "@mikro-orm/migrations";

export class Migration20261210203934_replayAnalysis extends Migration {
  override name = "Migration20261210203934_replayAnalysis";

  override up() {
    this.addSql(
      `create table "replay_analysis" ("id" uuid not null default gen_random_uuid(), "attempts" int not null default 0, "available_at" timestamptz not null default now(), "duration_seconds" real null, "error" text null, "file_size" int null, "file_stored" boolean not null default false, "finished_at" timestamptz null, "lease_expires_at" timestamptz null, "lease_id" uuid null, "parser_version" int null, "queued_at" timestamptz not null default now(), "replay_id" uuid not null, "status" text not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "replay_analysis" add constraint "replay_analysis_replay_id_unique" unique ("replay_id");`,
    );
    this.addSql(
      `create index "replay_analysis_status_available_at_index" on "replay_analysis" ("status", "available_at");`,
    );

    this.addSql(
      `alter table "match_game_player" add "aerial_touches" int null, add "average_boost" real null, add "average_speed" real null, add "big_pads" int null, add "demolitions_taken" int null, add "heatmap" jsonb null, add "kickoff_first_touches" int null, add "possession_seconds" real null, add "score" int null, add "seconds_behind_ball" real null, add "seconds_defensive_third" real null, add "seconds_in_air" real null, add "seconds_last_defender" real null, add "seconds_offensive_third" real null, add "seconds_played" real null, add "seconds_supersonic" real null, add "seconds_zero_boost" real null, add "small_pads" int null, add "stolen_big_pads" int null, add "touches" int null;`,
    );

    this.addSql(
      `alter table "replay_analysis" add constraint "replay_analysis_replay_id_foreign" foreign key ("replay_id") references "match_game_replay" ("id") on update cascade on delete cascade;`,
    );
  }

  override down() {
    this.addSql(`drop table if exists "replay_analysis" cascade;`);

    this.addSql(
      `alter table "match_game_player" drop column "aerial_touches", drop column "average_boost", drop column "average_speed", drop column "big_pads", drop column "demolitions_taken", drop column "heatmap", drop column "kickoff_first_touches", drop column "possession_seconds", drop column "score", drop column "seconds_behind_ball", drop column "seconds_defensive_third", drop column "seconds_in_air", drop column "seconds_last_defender", drop column "seconds_offensive_third", drop column "seconds_played", drop column "seconds_supersonic", drop column "seconds_zero_boost", drop column "small_pads", drop column "stolen_big_pads", drop column "touches";`,
    );
  }
}
