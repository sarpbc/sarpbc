import { Migration } from "@mikro-orm/migrations";

const TRACKED_TABLES = [
  "bracket_link",
  "contract",
  "league",
  "match",
  "match_game",
  "match_game_player",
  "match_game_replay",
  "match_lineup_player",
  "match_participants",
  "match_result",
  "news_article",
  "news_mention",
  "news_tweet",
  "on_this_day_fact",
  "player",
  "player_award",
  "player_photo",
  "player_platform_link",
  "post",
  "post_translation",
  "ranking_category",
  "ranking_event",
  "ranking_settings",
  "reply",
  "team",
  "team_alias",
  "topic",
  "tournament",
  "tournament_event",
  "tournament_participant",
  "tournament_participant_players",
  "tournament_prize",
  "tournament_prize_players",
  "twitch_streamer",
  "user",
];

export class Migration20270102090327_contentVersion extends Migration {
  override name = "Migration20270102090327_contentVersion";

  override up(): void | Promise<void> {
    this.addSql(`create table "content_change" ("id" bigserial primary key);`);

    this.addSql(`
      create function "record_content_change"() returns trigger language plpgsql as $$
      declare
        "transaction" text := pg_current_xact_id()::text;
        "change" bigint;
      begin
        if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then
          return null;
        end if;

        if current_setting('sarpbc.content_change', true) = "transaction" then
          return null;
        end if;

        insert into "content_change" default values returning "id" into "change";
        perform set_config('sarpbc.content_change', "transaction", true);

        if "change" % 1000 = 0 then
          delete from "content_change" where "id" in (
            select "id" from "content_change" where "id" < "change" - 1000 for update skip locked
          );
        end if;

        return null;
      end
      $$;
    `);

    for (const table of TRACKED_TABLES) {
      this.addSql(
        `create trigger "content_change" after insert or update or delete on "${table}" for each row execute function "record_content_change"();`,
      );
    }
  }

  override down(): void | Promise<void> {
    for (const table of TRACKED_TABLES) {
      this.addSql(`drop trigger "content_change" on "${table}";`);
    }

    this.addSql(`drop function "record_content_change"();`);
    this.addSql(`drop table if exists "content_change" cascade;`);
  }
}
