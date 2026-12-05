import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthDatabase } from "./auth-database";
import { UserModule } from "../../user/infrastructure/user.module";
import { BETTER_AUTH, createBetterAuth } from "./better-auth";
import type { AuthCookieConfig } from "./better-auth";
import { AuthGuard } from "./http/auth.guard";

export const betterAuthProvider = {
  inject: [ConfigService, AuthDatabase],
  provide: BETTER_AUTH,
  useFactory: (config: ConfigService, database: AuthDatabase) => {
    const cookie = config.getOrThrow<AuthCookieConfig>("authCookie");

    return createBetterAuth(database.pool, {
      adminUrl: config.getOrThrow<string>("admin_url"),
      apiUrl: config.getOrThrow<string>("api_url"),
      cookieDomain: cookie.domain,
      google: {
        clientId: config.getOrThrow<string>("google_client_id"),
        clientSecret: config.getOrThrow<string>("google_client_secret"),
      },
      secret: config.getOrThrow<string>("betterAuthSecret"),
      secureCookies: cookie.secure,
      trustedOrigins: config.getOrThrow<string[]>("corsOrigins"),
    });
  },
};

@Global()
@Module({
  exports: [BETTER_AUTH, AuthGuard, UserModule],
  imports: [UserModule],
  providers: [AuthDatabase, betterAuthProvider, AuthGuard],
})
export class AuthModule {}
