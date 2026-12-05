type AuthEvent = "user_logged_in" | "user_signed_up";

export const useAuthFlow = () => {
  const route = useRoute();
  const localePath = useLocalePath();
  const posthog = usePostHog();
  const user = useUser();

  const redirectTarget = () => {
    const raw = route.query.redirect;

    if (
      Array.isArray(raw) ||
      raw === null ||
      raw === undefined ||
      !raw.startsWith("/") ||
      raw.startsWith("//")
    ) {
      return localePath("/");
    }

    return raw;
  };

  const leaveIfSignedIn = async () => {
    if (user.value === undefined) {
      user.value = await getProfile();
    }

    if (user.value) {
      void navigateTo(redirectTarget());
    }
  };

  const submit = async (
    path: "/api/auth/sign-in/email" | "/api/auth/sign-up/email",
    body: Record<string, string>,
    event: AuthEvent,
  ) => {
    await apiFetch(path, { body, method: "POST" });

    const profile = await getProfile();
    user.value = profile;

    if (!profile) {
      return false;
    }

    posthog?.capture(event);
    void navigateTo(redirectTarget());

    return true;
  };

  const googleLogin = async () => {
    const { origin } = window.location;

    const { url } = await apiFetch<{ url: string }>("/api/auth/sign-in/social", {
      body: {
        callbackURL: new URL(redirectTarget(), origin).href,
        errorCallbackURL: new URL("/?authError=google", origin).href,
        provider: "google",
      },
      method: "POST",
    });

    window.location.href = url;
  };

  return { googleLogin, leaveIfSignedIn, submit };
};
