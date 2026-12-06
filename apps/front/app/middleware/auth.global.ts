import { isNonEmptyString } from "@sarpbc/utils";
import { getCookie } from "h3";
import { SESSION_COOKIES, getProfile, useAuthHydrated } from "~/composables/user";

/**
 * `undefined` = unknown, `null` = guest, `User` = authenticated.
 *
 * SSR resolves the visitor and marks auth as hydrated, so the header renders the right state
 * in the HTML and the browser does not ask again. It skips the profile request when the
 * httpOnly session cookie is absent.
 *
 * Nitro renders cached routes (SWR routeRules, flagged by `event.context.cache`) without request
 * cookies and shares the HTML with every visitor, so those pages leave the user unknown. The browser resolves it in
 * `plugins/session-revalidate.client.ts` after hydration; resolving it here, before hydration,
 * would mismatch the cached HTML.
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

  if (import.meta.client) {
    if (useNuxtApp().isHydrating === true) {
      return;
    }

    user.value = await getProfile();
    authHydrated.value = true;

    return;
  }

  const event = useRequestEvent();

  if (event?.context.cache !== undefined) {
    return;
  }

  const signedIn = SESSION_COOKIES.some((name) =>
    isNonEmptyString(event ? getCookie(event, name) : undefined),
  );

  user.value = signedIn ? await getProfile() : null;
  authHydrated.value = true;
});
