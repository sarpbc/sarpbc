import { Migration } from "@mikro-orm/migrations";

export class Migration20261220130000_playerRatingInputs extends Migration {
  override name = "Migration20261220130000_playerRatingInputs";

  override up() {
    this.addSql(
      `alter table "match_game_player" add "score" int null, add "seconds_played" real null, add "stolen_big_pads" int null;`,
    );
  }

  override down() {
    this.addSql(
      `alter table "match_game_player" drop column "score", drop column "seconds_played", drop column "stolen_big_pads";`,
    );
  }
}
