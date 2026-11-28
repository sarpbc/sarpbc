import { Migration } from "@mikro-orm/migrations";

const TABLES = ["league", "tournament_event", "tournament", "match", "team", "player"];

export class Migration20261128140000_addStaffFields extends Migration {
  override name = "Migration20261128140000_addStaffFields";

  override up() {
    for (const table of TABLES) {
      this.addSql(`alter table "${table}" add column "staff_fields" jsonb not null default '[]';`);
    }

    this.addSql(
      `update "tournament" set "staff_fields" = '["endAt"]'::jsonb where "end_at_corrected";`,
    );
    this.addSql(`alter table "tournament" drop column "end_at_corrected";`);
  }

  override down() {
    this.addSql(
      `alter table "tournament" add column "end_at_corrected" boolean not null default false;`,
    );
    this.addSql(
      `update "tournament" set "end_at_corrected" = true where "staff_fields" ? 'endAt';`,
    );

    for (const table of TABLES) {
      this.addSql(`alter table "${table}" drop column "staff_fields";`);
    }
  }
}
