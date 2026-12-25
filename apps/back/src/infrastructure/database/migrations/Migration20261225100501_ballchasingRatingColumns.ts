import { Migration } from "@mikro-orm/migrations";

export class Migration20261225100501_ballchasingRatingColumns extends Migration {
  override name = "Migration20261225100501_ballchasingRatingColumns";

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "match_game_player" add "ballchasing_demolitions_taken" numeric generated always as ((ballchasing_stats #>> '{demo,taken}')::numeric) stored null, add "ballchasing_goals_conceded_as_last_defender" numeric generated always as ((ballchasing_stats #>> '{positioning,goals_against_while_last_defender}')::numeric) stored null, add "ballchasing_seconds_behind_ball" numeric generated always as ((ballchasing_stats #>> '{positioning,time_behind_ball}')::numeric) stored null, add "ballchasing_seconds_offensive_third" numeric generated always as ((ballchasing_stats #>> '{positioning,time_offensive_third}')::numeric) stored null, add "ballchasing_small_pads_stolen" numeric generated always as ((ballchasing_stats #>> '{boost,count_stolen_small}')::numeric) stored null, add "has_ballchasing_stats" boolean generated always as (ballchasing_stats is not null) stored not null;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "match_game_player" drop column "ballchasing_demolitions_taken", drop column "ballchasing_goals_conceded_as_last_defender", drop column "ballchasing_seconds_behind_ball", drop column "ballchasing_seconds_offensive_third", drop column "ballchasing_small_pads_stolen", drop column "has_ballchasing_stats";`,
    );
  }
}
