import { Migration } from "@mikro-orm/migrations";

export class Migration20261129132833_flexibleBracketSlots extends Migration {
  override name = "Migration20261129132833_flexibleBracketSlots";

  override up() {
    this.addSql(`alter table "match_participants" drop constraint "match_participants_pkey";`);
    this.addSql(`alter table "match_participants" add "id" serial primary key;`);

    this.addSql(`alter table "match" add "first_side_empty" boolean not null default false;`);
    this.addSql(`alter table "bracket_link" add "slot" smallint null;`);
    this.addSql(
      `update "bracket_link" set "slot" = "ranked"."slot" from (select "id", row_number() over (partition by "match_id" order by ctid) - 1 as "slot" from "bracket_link") as "ranked" where "bracket_link"."id" = "ranked"."id";`,
    );
    this.addSql(`alter table "bracket_link" alter column "slot" set not null;`);
  }

  override down() {
    this.addSql(`alter table "bracket_link" drop column "slot";`);
    this.addSql(`alter table "match" drop column "first_side_empty";`);

    this.addSql(`alter table "match_participants" drop constraint "match_participants_pkey";`);
    this.addSql(`alter table "match_participants" drop column "id";`);
    this.addSql(
      `alter table "match_participants" add primary key ("match_id", "tournament_participant_id");`,
    );
  }
}
