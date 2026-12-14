import { Migration } from "@mikro-orm/migrations";

export class Migration20261214214235_matchParticipantIndexes extends Migration {
  override name = "Migration20261214214235_matchParticipantIndexes";

  override up(): void | Promise<void> {
    this.addSql(
      `create index "match_participants_match_id_index" on "match_participants" ("match_id");`,
    );
    this.addSql(
      `create index "match_participants_tournament_participant_id_index" on "match_participants" ("tournament_participant_id");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "match_participants_match_id_index";`);
    this.addSql(`drop index "match_participants_tournament_participant_id_index";`);
  }
}
