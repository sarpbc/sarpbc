import { isNonEmptyString } from "@sarpbc/utils";
import { getCookie } from "h3";
import { SESSION_COOKIES, getProfile, useAuthHydrated } from "~/composables/user";

/**
 * `undefined` = unknown, `null` = guest, `User` = authenticated.
 *
 * SSR skips the profile request when the httpOnly session cookie is absent.
 *
 * Nitro SWR routeRules ignore request cookies, so cached SSR can stamp `user = null`
 * even when a valid session cookie exists. Do **not** revalidate
 * that stamp in this middleware on the client — mutating `user` before / during
 * hydration (especially with `Lazy*` + `hydrate-on-idle` in the default layout)
 * mismatches the SWR HTML and can crash the app. Post-hydrate revalidation lives in
 * `plugins/session-revalidate.client.ts` (`onNuxtReady` → after suspense + idle).
 *
 * Read the token with h3 `getCookie` (not `useCookie`) so Nuxt never tries to
 * re-serialize the httpOnly session token into the payload / Set-Cookie.
 */
export default defineNuxtRouteMiddleware(async () => {
  const user = useUser();
  const authHydrated = useAuthHydrated();

  if (user.value !== undefined) {
    return;
  }

  // WARNING: client-only routes and SPA entry have no SSR user; initial SSR payloads (including SWR `null`) stay untouched until `session-revalidate.client` runs after hydration.
  if (import.meta.client) {
    user.value = await getProfile();
    authHydrated.value = true;

    return;
  }

  if (import.meta.server) {
    const event = useRequestEvent();

    const signedIn = SESSION_COOKIES.some((name) =>
      isNonEmptyString(event ? getCookie(event, name) : undefined),
    );

    if (!signedIn) {
      user.value = null;

      return;
    }
  }

  const profile = await getProfile();
  user.value = profile;
});
