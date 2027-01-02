import { isNonEmptyString } from "@sarpbc/utils";
import { getCookie } from "h3";
import { SESSION_COOKIES, getProfile, useAuthHydrated } from "~/composables/user";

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
