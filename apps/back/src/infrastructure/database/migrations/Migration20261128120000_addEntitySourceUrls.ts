import { Migration } from "@mikro-orm/migrations";

const TABLES = ["league", "tournament_event", "team", "player", "player_award"];

export class Migration20261128120000_addEntitySourceUrls extends Migration {
  override name = "Migration20261128120000_addEntitySourceUrls";

  override up() {
    for (const table of TABLES) {
      this.addSql(`alter table "${table}" add column "source_url" text null;`);
    }
  }

  override down() {
    for (const table of TABLES) {
      this.addSql(`alter table "${table}" drop column "source_url";`);
    }
  }
}
