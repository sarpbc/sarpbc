import { Migration } from "@mikro-orm/migrations";

export class Migration20261221090000_ballchasingPlayerStats extends Migration {
  override name = "Migration20261221090000_ballchasingPlayerStats";

  override up() {
    this.addSql(
      `alter table "match_game_player" drop column "score", drop column "stolen_big_pads", add "ballchasing_stats" jsonb null;`,
    );
  }

  override down() {
    this.addSql(
      `alter table "match_game_player" drop column "ballchasing_stats", add "score" int null, add "stolen_big_pads" int null;`,
    );
  }
}
