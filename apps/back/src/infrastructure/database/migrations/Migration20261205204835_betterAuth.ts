import { Migration } from "@mikro-orm/migrations";

export class Migration20261205204835_betterAuth extends Migration {
  override name = "Migration20261205204835_betterAuth";

  override up() {
    this.addSql(
      `create table "session" ("id" uuid not null default gen_random_uuid(), "created_at" timestamptz not null default now(), "expires_at" timestamptz not null, "ip_address" text null, "token" text not null, "updated_at" timestamptz not null default now(), "user_id" uuid not null, "user_agent" text null, primary key ("id"));`,
    );
    this.addSql(`alter table "session" add constraint "session_token_unique" unique ("token");`);
    this.addSql(`create index "session_user_id_index" on "session" ("user_id");`);

    this.addSql(
      `create table "account" ("id" uuid not null default gen_random_uuid(), "access_token" text null, "access_token_expires_at" timestamptz null, "account_id" text not null, "created_at" timestamptz not null default now(), "id_token" text null, "password" text null, "provider_id" text not null, "refresh_token" text null, "refresh_token_expires_at" timestamptz null, "scope" text null, "updated_at" timestamptz not null default now(), "user_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(`create index "account_user_id_index" on "account" ("user_id");`);
    this.addSql(
      `alter table "account" add constraint "account_provider_id_account_id_unique" unique ("provider_id", "account_id");`,
    );

    this.addSql(
      `create table "verification" ("id" uuid not null default gen_random_uuid(), "created_at" timestamptz not null default now(), "expires_at" timestamptz not null, "identifier" text not null, "updated_at" timestamptz not null default now(), "value" text not null, primary key ("id"));`,
    );
    this.addSql(`create index "verification_identifier_index" on "verification" ("identifier");`);

    this.addSql(
      `alter table "user" add "email_verified" boolean not null default false, add "updated_at" timestamptz not null default now();`,
    );
    this.addSql(`update "user" set "email" = lower("email");`);
    this.addSql(
      `insert into "account" ("user_id", "account_id", "provider_id", "password") select "id", "id"::text, 'credential', "password" from "user" where "password" is not null;`,
    );
    this.addSql(
      `insert into "account" ("user_id", "account_id", "provider_id") select "id", "google_id", 'google' from "user" where "google_id" is not null;`,
    );
    this.addSql(`update "user" set "email_verified" = true where "google_id" is not null;`);

    this.addSql(`drop index "user_email_index";`);
    this.addSql(`alter table "user" drop column "google_id", drop column "password";`);
    this.addSql(`alter table "user" add constraint "user_email_unique" unique ("email");`);

    this.addSql(
      `alter table "session" add constraint "session_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "account" add constraint "account_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );
  }

  override down() {
    this.addSql(`alter table "user" drop constraint "user_email_unique";`);
    this.addSql(
      `alter table "user" add "google_id" varchar(255) null, add "password" varchar(255) null;`,
    );
    this.addSql(
      `update "user" set "password" = "account"."password" from "account" where "account"."user_id" = "user"."id" and "account"."provider_id" = 'credential';`,
    );
    this.addSql(
      `update "user" set "google_id" = "account"."account_id" from "account" where "account"."user_id" = "user"."id" and "account"."provider_id" = 'google';`,
    );
    this.addSql(`alter table "user" drop column "email_verified", drop column "updated_at";`);
    this.addSql(`create index "user_email_index" on "user" ("email");`);

    this.addSql(`drop table if exists "session" cascade;`);
    this.addSql(`drop table if exists "account" cascade;`);
    this.addSql(`drop table if exists "verification" cascade;`);
  }
}
