import { Migration } from "@mikro-orm/migrations";

const CATEGORIES = [
  { events: "^rlcs-world-championship-2026$", name: "RLCS World Championship", points: 1000 },
  { events: "^rlcs-major-(boston|paris)-2026$", name: "RLCS Major", points: 700 },
  { events: "^esports-world-cup-2026$", name: "Esports World Cup", points: 700 },
  {
    events: "^rlcs-club-championship-kick-off-2027$",
    name: "Club Championship Kick-Off",
    points: 700,
  },
  { events: "^rlcs-eu-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open EU", points: 100 },
  {
    events: "^rlcs-na-((boston|paris)-(major-|)open-[2-6]|major-3-open-qualifier-season-3)-2026$",
    name: "Open NA",
    points: 80,
  },
  { events: "^rlcs-sa-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open SAM", points: 40 },
  { events: "^rlcs-mena-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open MENA", points: 40 },
  { events: "^rlcs-oc-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open OCE", points: 20 },
  { events: "^rlcs-apac-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open APAC", points: 20 },
  { events: "^rlcs-ssa-(boston|paris)-(major-|)open-[2-6]-2026$", name: "Open SSA", points: 20 },
  { events: "^club-championship-europe-kick-off-open$", name: "Club Open EU", points: 60 },
  { events: "^rlcs-club-kick-off-open-na-2027$", name: "Club Open NA", points: 50 },
  { events: "^rlcs-club-kick-off-open-sam-2027$", name: "Club Open SAM", points: 30 },
  { events: "^rlcs-club-kick-off-open-mena-2027$", name: "Club Open MENA", points: 30 },
  { events: "^coupe-de-france-slash-2026$", name: "Coupe de France", points: 50 },
];

export class Migration20261215225057_ranking extends Migration {
  override name = "Migration20261215225057_ranking";

  override up(): void | Promise<void> {
    this.addSql(
      `create table "ranking_category" ("id" uuid not null default gen_random_uuid(), "name" text not null, "points" int not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "ranking_category" add constraint "ranking_category_name_unique" unique ("name");`,
    );

    this.addSql(
      `create table "ranking_settings" ("id" smallint not null default 1, "expiry_months" smallint not null, "first_share" smallint not null, "full_months" smallint not null, "partial_roster_share" smallint not null, "second_share" smallint not null, "top_eight_share" smallint not null, "top_four_share" smallint not null, "top_sixteen_share" smallint not null, primary key ("id"));`,
    );

    this.addSql(
      `create table "ranking_event" ("id" uuid not null default gen_random_uuid(), "category_id" uuid not null, "event_id" varchar(255) not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "ranking_event_category_id_index" on "ranking_event" ("category_id");`,
    );
    this.addSql(
      `alter table "ranking_event" add constraint "ranking_event_event_id_unique" unique ("event_id");`,
    );

    this.addSql(
      `alter table "ranking_event" add constraint "ranking_event_category_id_foreign" foreign key ("category_id") references "ranking_category" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "ranking_event" add constraint "ranking_event_event_id_foreign" foreign key ("event_id") references "tournament_event" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `insert into "ranking_settings" ("first_share", "second_share", "top_four_share", "top_eight_share", "top_sixteen_share", "partial_roster_share", "full_months", "expiry_months") values (100, 70, 45, 25, 10, 67, 3, 12);`,
    );

    for (const { events, name, points } of CATEGORIES) {
      this.addSql(
        `insert into "ranking_category" ("name", "points") values ('${name}', ${points});`,
      );
      this.addSql(
        `insert into "ranking_event" ("category_id", "event_id") select "c"."id", "e"."id" from "ranking_category" "c", "tournament_event" "e" where "c"."name" = '${name}' and "e"."slug" ~ '${events}';`,
      );
    }
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "ranking_settings" cascade;`);
    this.addSql(`drop table if exists "ranking_event" cascade;`);
    this.addSql(`drop table if exists "ranking_category" cascade;`);
  }
}
