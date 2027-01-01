<script lang="ts" setup>
import { LAST_LOGIN_METHOD_COOKIE } from "@sarpbc/types";
import type { SocialProvider } from "~/composables/use-auth-flow";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

setPageSeo({
  description: t("page.login.seoDescription"),
  noIndex: true,
  title: t("page.login.seoTitle"),
});

const { leaveIfSignedIn, submit, socialLogin } = useAuthFlow();

interface LoginState {
  email: string;
  password: string;
}

const state = reactive<LoginState>({
  email: "",
  password: "",
});

const pending = ref(false);
const errorMessage = ref<string | null>(null);

const emailOpen = ref(false);
const emailInput = useTemplateRef("emailInput");

const focusEmail = () => {
  if (emailOpen.value) {
    emailInput.value?.focus();
  }
};

type SignInMethod = SocialProvider | "email";

const SIGN_IN_METHODS = [
  { id: "google", label: "page.authentication.continueWithGoogle" },
  { id: "twitch", label: "page.authentication.continueWithTwitch" },
  { id: "email", label: "page.authentication.continueWithEmail" },
] as const satisfies readonly { id: SignInMethod; label: string }[];

const lastMethod = useCookie<string | null>(LAST_LOGIN_METHOD_COOKIE, { readonly: true });

const chooseMethod = (method: SignInMethod) => {
  if (method === "email") {
    emailOpen.value = true;

    return;
  }

  void socialLogin(method);
};

onMounted(leaveIfSignedIn);

const signInFailureMessage = (cause: unknown) => {
  const { reason } = apiFailure(cause, "signing in", {
    statuses: { 400: "invalid_credentials", 429: "rate_limited" },
  });

  switch (reason) {
    case "invalid_credentials":
    case "unauthorized": {
      return t("page.authentication.errors.loginFailed");
    }

    case "rate_limited": {
      return t("page.authentication.errors.tooManyAttempts");
    }

    default: {
      return t("page.authentication.errors.loginUnavailable");
    }
  }
};

// oxlint-disable-next-line landmines/no-comments
/**
 * Sign in to an existing sarpbc.org account. Use when the user is signed out and wants to comment, post on the forum or play pick'ems.
 * @tool confirm
 */
const signIn = async (event: Event) => {
  event.preventDefault();

  if (pending.value) {
    return;
  }

  pending.value = true;
  errorMessage.value = null;

  try {
    const signedIn = await submit(
      "/auth/sign-in/email",
      { email: state.email.trim(), password: state.password },
      "user_logged_in",
    );

    if (!signedIn) {
      errorMessage.value = t("page.authentication.errors.loginUnavailable");
    }
  } catch (error) {
    errorMessage.value = signInFailureMessage(error);
  } finally {
    pending.value = false;
  }
};
</script>

<template>
  <div class="w-full flex flex-col items-center px-2 pt-16 md:pt-32">
    <HubCrossCard class="w-full max-w-88 p-4">
      <div class="w-full flex flex-col items-center justify-center">
        <img src="/sarpbc.svg" alt="" width="48" height="48" class="size-12" />
        <h1 class="mt-4 mb-8 text-center text-xl font-medium tracking-tight text-balance">
          {{ $t("page.authentication.loginTitle") }}
        </h1>

        <Transition name="auth-step" mode="out-in" @after-enter="focusEmail">
          <div v-if="!emailOpen" key="methods" class="w-full flex flex-col gap-4">
            <div v-for="method in SIGN_IN_METHODS" :key="method.id" class="relative">
              <SButton
                :label="$t(method.label)"
                variant="secondary"
                size="lg"
                block
                @click="chooseMethod(method.id)"
              />
              <span
                v-if="lastMethod === method.id"
                class="pointer-events-none absolute top-0 right-0 flex translate-x-1/4 -translate-y-2/3 rounded-full bg-default"
              >
                <SBadge
                  :label="$t('page.authentication.lastUsed')"
                  color="info"
                  class="rounded-full py-0.5"
                />
              </span>
            </div>

            <p class="mt-3 text-center text-sm text-muted">
              {{ $t("page.authentication.noAccount") }}
              <SLink
                variant="secondary"
                :to="{ path: $localePath('/register'), query: $route.query }"
              >
                {{ $t("page.authentication.register") }}</SLink
              >.
            </p>
          </div>

          <div v-else key="email" class="w-full flex flex-col items-center">
            <form class="w-full h-fit" method="post" @submit="signIn">
              <SFormField :label="$t('page.authentication.email')" class="w-full pb-4">
                <SInput
                  ref="emailInput"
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

              <p v-if="errorMessage" role="alert" class="-mt-4 mb-4 text-sm text-red-text">
                {{ errorMessage }}
              </p>

              <SButton
                :label="
                  pending ? $t('page.authentication.loggingIn') : $t('page.authentication.logIn')
                "
                type="submit"
                :loading="pending"
                :disabled="pending"
                size="lg"
                block
              />
            </form>

            <SButton
              icon="i-fluent-arrow-left-24-regular"
              :label="$t('page.authentication.otherMethods')"
              variant="tertiary"
              class="mt-3"
              @click="emailOpen = false"
            />
          </div>
        </Transition>
      </div>
    </HubCrossCard>
  </div>
</template>
