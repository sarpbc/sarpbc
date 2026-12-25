import { Migration } from "@mikro-orm/migrations";

export class Migration20261225092359_readPathIndexes extends Migration {
  override name = "Migration20261225092359_readPathIndexes";

  override up(): void | Promise<void> {
    this.addSql(`create index "player_team_id_index" on "player" ("team_id");`);

    this.addSql(`create index "player_photo_player_id_index" on "player_photo" ("player_id");`);

    this.addSql(`create index "contract_player_id_index" on "contract" ("player_id");`);
    this.addSql(`create index "contract_team_id_index" on "contract" ("team_id");`);

    this.addSql(`create index "tournament_winner_id_index" on "tournament" ("winner_id");`);

    this.addSql(
      `create index "tournament_participant_tournament_id_index" on "tournament_participant" ("tournament_id");`,
    );

    this.addSql(
      `create index "tournament_participant_players_player_id_index" on "tournament_participant_players" ("player_id");`,
    );

    this.addSql(`create index "player_award_player_id_index" on "player_award" ("player_id");`);

    this.addSql(`create index "match_tournament_id_index" on "match" ("tournament_id");`);
    this.addSql(`create index "match_winner_id_index" on "match" ("winner_id");`);

    this.addSql(`create index "bracket_link_match_id_index" on "bracket_link" ("match_id");`);
    this.addSql(
      `create index "bracket_link_previous_match_id_index" on "bracket_link" ("previous_match_id");`,
    );

    this.addSql(`create index "tournament_prize_team_id_index" on "tournament_prize" ("team_id");`);

    this.addSql(
      `create index "tournament_prize_players_player_id_index" on "tournament_prize_players" ("player_id");`,
    );

    this.addSql(`create index "post_topic_id_index" on "post" ("topic_id");`);

    this.addSql(`create index "reply_match_id_index" on "reply" ("match_id");`);
    this.addSql(`create index "reply_news_article_id_index" on "reply" ("news_article_id");`);
    this.addSql(`create index "reply_post_id_index" on "reply" ("post_id");`);
    this.addSql(`create index "reply_reply_to_id_index" on "reply" ("reply_to_id");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "bracket_link_match_id_index";`);
    this.addSql(`drop index "bracket_link_previous_match_id_index";`);

    this.addSql(`drop index "contract_player_id_index";`);
    this.addSql(`drop index "contract_team_id_index";`);

    this.addSql(`drop index "match_tournament_id_index";`);
    this.addSql(`drop index "match_winner_id_index";`);

    this.addSql(`drop index "player_team_id_index";`);

    this.addSql(`drop index "player_award_player_id_index";`);

    this.addSql(`drop index "player_photo_player_id_index";`);

    this.addSql(`drop index "post_topic_id_index";`);

    this.addSql(`drop index "reply_match_id_index";`);
    this.addSql(`drop index "reply_news_article_id_index";`);
    this.addSql(`drop index "reply_post_id_index";`);
    this.addSql(`drop index "reply_reply_to_id_index";`);

    this.addSql(`drop index "tournament_winner_id_index";`);

    this.addSql(`drop index "tournament_participant_tournament_id_index";`);

    this.addSql(`drop index "tournament_participant_players_player_id_index";`);

    this.addSql(`drop index "tournament_prize_team_id_index";`);

    this.addSql(`drop index "tournament_prize_players_player_id_index";`);
  }
}
