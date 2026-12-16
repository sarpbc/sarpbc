<script lang="ts" setup>
import { isStaffUser } from "@sarpbc/utils";

const toast = useToast();
const { t } = useI18n();
const route = useRoute();
const user = useUser();

const state = reactive({ email: "", password: "" });
const pending = ref(false);

onMounted(async () => {
  if (user.value === undefined) {
    user.value = await getProfile();
  }

  if (isStaffUser(user.value) && !isOAuthSignIn(route.query)) {
    await navigateTo("/");
  }
});

const signInFailureMessage = (status: number) => {
  switch (status) {
    case 400:
    case 401: {
      return t("page.authentication.errors.loginFailed");
    }

    case 429: {
      return t("page.authentication.errors.tooManyAttempts");
    }

    default: {
      return t("page.authentication.errors.loginUnavailable");
    }
  }
};

const onSubmit = async () => {
  if (pending.value) {
    return;
  }

  pending.value = true;

  try {
    const { data, error } = await useAuthClient().signIn.email({
      email: state.email.trim(),
      password: state.password,
    });

    if (error) {
      toast.add({
        color: "danger",
        title: signInFailureMessage(error.status),
      });

      return;
    }

    const profile = await getProfile();
    user.value = profile;

    if (isStaffUser(profile)) {
      if (!followOAuthRedirect(data)) {
        await navigateTo("/");
      }

      return;
    }

    user.value = null;
    toast.add({ color: "danger", title: t("page.authentication.errors.notAdmin") });
  } catch (error) {
    console.error("Error signing in:", error);
    toast.add({ color: "danger", title: t("page.authentication.errors.loginUnavailable") });
  } finally {
    pending.value = false;
  }
};

const socialLogin = async (provider: "google" | "twitch") => {
  await useAuthClient().signIn.social({
    callbackURL: window.location.origin,
    errorCallbackURL: new URL("/login", window.location.origin).href,
    provider,
  });
};
</script>

<template>
  <div class="flex h-full w-full flex-col items-center justify-center">
    <CrossCard class="p-4">
      <div class="flex w-full flex-col items-center justify-center">
        <img
          src="/sarpbc.svg"
          :alt="$t('page.home.logoAlt')"
          width="48"
          height="48"
          decoding="async"
          class="size-12 bg-transparent"
        />
        <h1 class="mt-2 w-fit text-2xl font-bold">
          {{ $t("page.authentication.login") }}
        </h1>
        <p class="mt-2 mb-6 w-fit text-center text-sm font-light text-muted">
          {{ $t("page.authentication.staffOnly") }}
        </p>

        <SButton
          icon="i-logos-google-icon"
          :label="$t('page.authentication.continueWithGoogle')"
          variant="secondary"
          block
          @click="socialLogin('google')"
        />

        <SButton
          icon="i-logos-twitch"
          :label="$t('page.authentication.continueWithTwitch')"
          variant="secondary"
          block
          class="mt-3"
          @click="socialLogin('twitch')"
        />

        <SSeparator :label="$t('page.authentication.or')" class="my-6" />

        <form class="h-fit w-80" method="post" @submit.prevent="onSubmit">
          <SFormField :label="$t('page.authentication.email')" class="w-full pb-4">
            <SInput
              v-model="state.email"
              type="email"
              autocomplete="email"
              spellcheck="false"
              class="w-full"
            />
          </SFormField>

          <SFormField :label="$t('page.authentication.password')" class="w-full pb-8">
            <SInput
              v-model="state.password"
              type="password"
              autocomplete="current-password"
              class="w-full"
            />
          </SFormField>

          <SButton
            :label="pending ? $t('page.authentication.loggingIn') : $t('page.authentication.logIn')"
            type="submit"
            :loading="pending"
            :disabled="pending"
            block
          />
        </form>
      </div>
    </CrossCard>
  </div>
</template>
