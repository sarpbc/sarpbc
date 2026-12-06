import { Migration } from "@mikro-orm/migrations";

export class Migration20261206160000_systemProposals extends Migration {
  override name = "Migration20261206160000_systemProposals";

  override up() {
    this.addSql(
      `alter table "roster_proposal" drop constraint "roster_proposal_proposed_by_id_foreign";`,
    );

    this.addSql(`alter table "roster_proposal" alter column "proposed_by_id" drop not null;`);

    this.addSql(
      `alter table "roster_proposal" add constraint "roster_proposal_proposed_by_id_foreign" foreign key ("proposed_by_id") references "user" ("id") on update cascade on delete set null;`,
    );
  }

  override down() {
    this.addSql(
      `alter table "roster_proposal" drop constraint "roster_proposal_proposed_by_id_foreign";`,
    );

    this.addSql(`delete from "roster_proposal" where "proposed_by_id" is null;`);

    this.addSql(`alter table "roster_proposal" alter column "proposed_by_id" set not null;`);

    this.addSql(
      `alter table "roster_proposal" add constraint "roster_proposal_proposed_by_id_foreign" foreign key ("proposed_by_id") references "user" ("id") on update cascade;`,
    );
  }
}
