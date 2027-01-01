<script lang="ts" setup>
import type { SocialProvider } from "~/composables/use-auth-flow";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

setPageSeo({
  description: t("page.register.seoDescription"),
  noIndex: true,
  title: t("page.register.seoTitle"),
});

const { leaveIfSignedIn, submit, socialLogin } = useAuthFlow();

interface RegisterState {
  userName: string;
  email: string;
  password: string;
}

const state = reactive<RegisterState>({
  email: "",
  password: "",
  userName: "",
});

const errorMessage = ref<string | null>(null);
const emailError = ref<string | null>(null);

type RegisterStep = "methods" | "credentials" | "userName";

const step = ref<RegisterStep>("methods");
const emailInput = useTemplateRef("emailInput");
const userNameInput = useTemplateRef("userNameInput");

const stepInputs = {
  credentials: emailInput,
  methods: null,
  userName: userNameInput,
} satisfies Record<RegisterStep, typeof emailInput | null>;

const focusStep = () => {
  stepInputs[step.value]?.value?.focus();
};

const toUserName = (event: Event) => {
  event.preventDefault();
  emailError.value = null;
  step.value = "userName";
};

type SignInMethod = SocialProvider | "email";

const SIGN_IN_METHODS = [
  { id: "google", label: "page.authentication.continueWithGoogle" },
  { id: "twitch", label: "page.authentication.continueWithTwitch" },
  { id: "email", label: "page.authentication.continueWithEmail" },
] as const satisfies readonly { id: SignInMethod; label: string }[];

const chooseMethod = (method: SignInMethod) => {
  if (method === "email") {
    step.value = "credentials";

    return;
  }

  void socialLogin(method);
};

onMounted(leaveIfSignedIn);

const showSignUpFailure = (cause: unknown) => {
  const { reason } = apiFailure(cause, "signing up", {
    codes: { USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email_taken" },
    statuses: { 400: "invalid", 422: "invalid", 429: "rate_limited" },
  });

  switch (reason) {
    case "email_taken": {
      emailError.value = t("page.authentication.errors.emailTaken");
      step.value = "credentials";
      break;
    }

    case "invalid": {
      errorMessage.value = t("page.authentication.errors.signUpFailed");
      break;
    }

    case "rate_limited": {
      errorMessage.value = t("page.authentication.errors.tooManyAttempts");
      break;
    }

    default: {
      errorMessage.value = t("page.authentication.errors.signUpUnavailable");
    }
  }
};

// oxlint-disable-next-line landmines/no-comments
/**
 * Create a sarpbc.org account. Use when the user has no account yet and wants to comment, post on the forum or play pick'ems.
 * @tool confirm
 */
const createAccount = async (event: Event) => {
  event.preventDefault();
  errorMessage.value = null;

  try {
    const signedUp = await submit(
      "/auth/sign-up/email",
      { email: state.email, name: state.userName, password: state.password },
      "user_signed_up",
    );

    if (!signedUp) {
      errorMessage.value = t("page.authentication.errors.signUpUnavailable");
    }
  } catch (error) {
    showSignUpFailure(error);
  }
};
</script>

<template>
  <div class="w-full flex flex-col items-center px-2 pt-16 md:pt-32">
    <HubCrossCard class="w-full max-w-88 p-4">
      <div class="w-full flex flex-col items-center justify-center">
        <img src="/sarpbc.svg" alt="" width="48" height="48" class="size-12" />
        <h1 class="mt-4 mb-8 text-center text-xl font-medium tracking-tight text-balance">
          {{ $t("page.authentication.registerTitle") }}
        </h1>

        <Transition name="auth-step" mode="out-in" @after-enter="focusStep">
          <div v-if="step === 'methods'" key="methods" class="w-full flex flex-col gap-3">
            <SButton
              v-for="method in SIGN_IN_METHODS"
              :key="method.id"
              :label="$t(method.label)"
              variant="secondary"
              size="lg"
              block
              @click="chooseMethod(method.id)"
            />
          </div>

          <div
            v-else-if="step === 'credentials'"
            key="credentials"
            class="w-full flex flex-col items-center"
          >
            <form class="w-full h-fit" method="post" @submit="toUserName">
              <SFormField
                :label="$t('page.authentication.email')"
                :error="emailError"
                class="w-full pb-4"
              >
                <SInput
                  ref="emailInput"
                  v-model="state.email"
                  type="email"
                  autocomplete="email"
                  spellcheck="false"
                  required
                  class="w-full"
                />
              </SFormField>

              <SFormField
                :label="$t('page.authentication.password')"
                :description="$t('page.authentication.passwordDescription')"
                class="w-full pb-8"
              >
                <SInput
                  v-model="state.password"
                  type="password"
                  autocomplete="new-password"
                  minlength="8"
                  maxlength="100"
                  required
                  class="w-full"
                />
              </SFormField>

              <SButton :label="$t('common.next')" type="submit" size="lg" block />
            </form>

            <SButton
              icon="i-fluent-arrow-left-24-regular"
              :label="$t('page.authentication.otherMethods')"
              variant="tertiary"
              class="mt-3"
              @click="step = 'methods'"
            />
          </div>

          <div v-else key="userName" class="w-full flex flex-col items-center">
            <form class="w-full h-fit" method="post" @submit="createAccount">
              <SFormField
                :label="$t('page.authentication.userName')"
                :description="$t('page.authentication.userNameDescription')"
                class="w-full pb-8"
              >
                <SInput
                  ref="userNameInput"
                  v-model="state.userName"
                  type="text"
                  autocomplete="username"
                  spellcheck="false"
                  required
                  class="w-full"
                />
              </SFormField>

              <p v-if="errorMessage" role="alert" class="-mt-4 mb-4 text-sm text-red-text">
                {{ errorMessage }}
              </p>

              <SButton
                :label="$t('page.authentication.toRegister')"
                type="submit"
                size="lg"
                block
              />
            </form>

            <SButton
              icon="i-fluent-arrow-left-24-regular"
              :label="$t('page.authentication.back')"
              variant="tertiary"
              class="mt-3"
              @click="step = 'credentials'"
            />
          </div>
        </Transition>

        <p class="mt-6 text-sm text-muted">
          {{ $t("page.authentication.alreadyHaveAnAccount") }}
          <SLink variant="secondary" :to="{ path: $localePath('/login'), query: $route.query }">
            {{ $t("page.authentication.login") }}</SLink
          >.
        </p>
      </div>
    </HubCrossCard>
  </div>
</template>
