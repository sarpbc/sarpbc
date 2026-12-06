import { Migration } from "@mikro-orm/migrations";

export class Migration20261206170000_matchDateIndexes extends Migration {
  override name = "Migration20261206170000_matchDateIndexes";

  override up() {
    this.addSql(`create index "match_begin_at_index" on "match" ("begin_at");`);
    this.addSql(`create index "match_end_at_index" on "match" ("end_at");`);
  }

  override down() {
    this.addSql(`drop index "match_begin_at_index";`);
    this.addSql(`drop index "match_end_at_index";`);
  }
}
