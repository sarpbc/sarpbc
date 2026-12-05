import { Migration } from "@mikro-orm/migrations";

export class Migration20261205221824_mcpOAuth extends Migration {
  override name = "Migration20261205221824_mcpOAuth";

  override up(): void | Promise<void> {
    this.addSql(
      `create table "jwks" ("id" uuid not null default gen_random_uuid(), "alg" text null, "created_at" timestamptz not null, "crv" text null, "expires_at" timestamptz null, "private_key" text not null, "public_key" text not null, primary key ("id"));`,
    );

    this.addSql(
      `create table "oauth_client_assertion" ("id" text not null, "expires_at" timestamptz not null, primary key ("id"));`,
    );

    this.addSql(
      `create table "oauth_resource" ("id" uuid not null default gen_random_uuid(), "access_token_ttl" int null, "allowed_scopes" jsonb null, "created_at" timestamptz null, "custom_claims" jsonb null, "disabled" boolean null, "dpop_bound_access_tokens_required" boolean null, "identifier" text not null, "metadata" jsonb null, "name" text not null, "policy_version" int null, "refresh_token_ttl" int null, "signing_algorithm" text null, "signing_key_id" text null, "updated_at" timestamptz null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_resource" add constraint "oauth_resource_identifier_unique" unique ("identifier");`,
    );

    this.addSql(
      `create table "oauth_client" ("id" uuid not null default gen_random_uuid(), "application_type" text null, "backchannel_logout_session_required" boolean null, "backchannel_logout_uri" text null, "client_credentials_scopes" jsonb null, "client_discovery_id" text null, "client_id" text not null, "client_secret" text null, "contacts" jsonb null, "created_at" timestamptz null, "disabled" boolean null, "dpop_bound_access_tokens" boolean null, "enable_end_session" boolean null, "grant_types" jsonb null, "icon" text null, "jwks" text null, "jwks_uri" text null, "metadata" jsonb null, "name" text null, "policy" text null, "post_logout_redirect_uris" jsonb null, "redirect_uris" jsonb not null, "reference_id" text null, "require_pkce" boolean null, "response_types" jsonb null, "scopes" jsonb null, "skip_consent" boolean null, "software_id" text null, "software_statement" text null, "software_version" text null, "subject_type" text null, "token_endpoint_auth_method" text null, "tos" text null, "updated_at" timestamptz null, "uri" text null, "user_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_client" add constraint "oauth_client_client_id_unique" unique ("client_id");`,
    );
    this.addSql(`create index "oauth_client_user_id_index" on "oauth_client" ("user_id");`);

    this.addSql(
      `create table "oauth_refresh_token" ("id" uuid not null default gen_random_uuid(), "auth_time" timestamptz null, "authorization_code_id" text null, "client_id" text not null, "confirmation" jsonb null, "created_at" timestamptz not null, "expires_at" timestamptz not null, "reference_id" text null, "requested_user_info_claims" jsonb null, "resources" jsonb null, "revoked" timestamptz null, "rotated_at" timestamptz null, "rotation_replay_expires_at" timestamptz null, "rotation_replay_response" text null, "scopes" jsonb not null, "session_id" uuid null, "token" text not null, "user_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "oauth_refresh_token_authorization_code_id_index" on "oauth_refresh_token" ("authorization_code_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_client_id_index" on "oauth_refresh_token" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_session_id_index" on "oauth_refresh_token" ("session_id");`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_token_unique" unique ("token");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_user_id_index" on "oauth_refresh_token" ("user_id");`,
    );

    this.addSql(
      `create table "oauth_consent" ("id" uuid not null default gen_random_uuid(), "client_id" text not null, "created_at" timestamptz not null, "reference_id" text null, "requested_user_info_claims" jsonb null, "resources" jsonb null, "scopes" jsonb not null, "updated_at" timestamptz not null, "user_id" uuid null, primary key ("id"));`,
    );
    this.addSql(`create index "oauth_consent_client_id_index" on "oauth_consent" ("client_id");`);
    this.addSql(`create index "oauth_consent_user_id_index" on "oauth_consent" ("user_id");`);

    this.addSql(
      `create table "oauth_client_resource" ("id" uuid not null default gen_random_uuid(), "client_id" text not null, "created_at" timestamptz null, "metadata" jsonb null, "resource_id" text not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "oauth_client_resource_client_id_index" on "oauth_client_resource" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_client_resource_resource_id_index" on "oauth_client_resource" ("resource_id");`,
    );
    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_client_id_resource_id_unique" unique ("client_id", "resource_id");`,
    );

    this.addSql(
      `create table "oauth_access_token" ("id" uuid not null default gen_random_uuid(), "authorization_code_id" text null, "client_id" text not null, "confirmation" jsonb null, "created_at" timestamptz not null, "expires_at" timestamptz not null, "reference_id" text null, "refresh_id" uuid null, "requested_user_info_claims" jsonb null, "resources" jsonb null, "revoked" timestamptz null, "scopes" jsonb not null, "session_id" uuid null, "token" text not null, "user_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `create index "oauth_access_token_authorization_code_id_index" on "oauth_access_token" ("authorization_code_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_client_id_index" on "oauth_access_token" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_refresh_id_index" on "oauth_access_token" ("refresh_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_session_id_index" on "oauth_access_token" ("session_id");`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_token_unique" unique ("token");`,
    );
    this.addSql(
      `create index "oauth_access_token_user_id_index" on "oauth_access_token" ("user_id");`,
    );

    this.addSql(`drop table if exists "personal_access_token" cascade;`);

    this.addSql(
      `alter table "oauth_client" add constraint "oauth_client_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_session_id_foreign" foreign key ("session_id") references "session" ("id") on update cascade on delete set null;`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "oauth_consent" add constraint "oauth_consent_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_consent" add constraint "oauth_consent_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_resource_id_foreign" foreign key ("resource_id") references "oauth_resource" ("identifier") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_refresh_id_foreign" foreign key ("refresh_id") references "oauth_refresh_token" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_session_id_foreign" foreign key ("session_id") references "session" ("id") on update cascade on delete set null;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "oauth_client_resource" drop constraint "oauth_client_resource_resource_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" drop constraint "oauth_refresh_token_client_id_foreign";`,
    );
    this.addSql(`alter table "oauth_consent" drop constraint "oauth_consent_client_id_foreign";`);
    this.addSql(
      `alter table "oauth_client_resource" drop constraint "oauth_client_resource_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_refresh_id_foreign";`,
    );

    this.addSql(
      `create table "personal_access_token" ("id" uuid not null default gen_random_uuid(), "owner_id" uuid not null, "name" varchar(255) not null, "token_hash" varchar(255) not null, "created_at" timestamptz(6) not null default now(), "last_used_at" timestamptz(6) null, "revoked_at" timestamptz(6) null, primary key ("id"));`,
    );
    this.addSql(
      `create index "personal_access_token_owner_id_index" on "personal_access_token" ("owner_id");`,
    );
    this.addSql(
      `alter table "personal_access_token" add constraint "personal_access_token_token_hash_unique" unique ("token_hash");`,
    );

    this.addSql(`drop table if exists "jwks" cascade;`);
    this.addSql(`drop table if exists "oauth_client_assertion" cascade;`);
    this.addSql(`drop table if exists "oauth_resource" cascade;`);
    this.addSql(`drop table if exists "oauth_client" cascade;`);
    this.addSql(`drop table if exists "oauth_refresh_token" cascade;`);
    this.addSql(`drop table if exists "oauth_consent" cascade;`);
    this.addSql(`drop table if exists "oauth_client_resource" cascade;`);
    this.addSql(`drop table if exists "oauth_access_token" cascade;`);

    this.addSql(
      `alter table "personal_access_token" add constraint "personal_access_token_owner_id_foreign" foreign key ("owner_id") references "user" ("id") on update cascade on delete no action;`,
    );
  }
}
