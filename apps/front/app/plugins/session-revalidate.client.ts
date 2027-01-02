import { fetchProfile, useAuthHydrated } from "~/composables/user";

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
