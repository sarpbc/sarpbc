import { fetchProfile, useAuthHydrated } from "~/composables/user";

/**
 * Resolve the visitor after hydration when SSR could not: SWR-cached pages render without
 * cookies and leave the user unknown (see `middleware/auth.global.ts`).
 *
 * Uses `onNuxtReady`, which waits for `app:suspense:resolve` then an idle callback, so `user`
 * never changes during hydration.
 *
 * Do **not** call `getProfile()` / `apiFetch()` from `onNuxtReady`: those call
 * `useRuntimeConfig()` which requires setup context. Create the client during
 * plugin setup and hand it to `fetchProfile`.
 */
export default defineNuxtPlugin(() => {
  const user = useUser();
  const authHydrated = useAuthHydrated();
  const api = createApiClient();

  onNuxtReady(async () => {
    if (authHydrated.value) {
      return;
    }

    try {
      user.value = await fetchProfile(api);
    } catch {
      if (user.value === undefined) {
        user.value = null;
      }
    } finally {
      authHydrated.value = true;
    }
  });
});
