<script lang="ts" setup>
definePageMeta({ layout: "login" });

const route = useRoute();
const toast = useToast();
const { t } = useI18n();
const user = useUser();

const clientId = computed(() => String(route.query.client_id ?? ""));

const redirectTarget = computed(() => {
  const uri = String(route.query.redirect_uri ?? "");

  if (!URL.canParse(uri)) {
    return uri;
  }

  const url = new URL(uri);

  return url.protocol === "http:" || url.protocol === "https:"
    ? url.host
    : `${url.protocol}//${url.host}`;
});

const { data: client, status } = await useLazyAsyncData(
  () => `oauth-client-${clientId.value}`,
  async () => {
    const { data } = await useAuthClient().oauth2.publicClient({
      query: { client_id: clientId.value },
    });

    return data;
  },
  { server: false },
);

const clientName = computed(
  () => client.value?.client_name ?? t("page.oauthConsent.unknownClient"),
);

const pending = ref<"allow" | "deny" | null>(null);

const decide = async (accept: boolean) => {
  if (pending.value) {
    return;
  }

  pending.value = accept ? "allow" : "deny";

  try {
    const { data, error } = await useAuthClient().oauth2.consent({ accept });

    if (!error && followOAuthRedirect(data)) {
      return;
    }

    toast.add({ color: "danger", title: error?.message ?? t("page.oauthConsent.failed") });
  } catch {
    toast.add({ color: "danger", title: t("page.oauthConsent.failed") });
  }

  pending.value = null;
};
</script>

<template>
  <div class="flex h-full w-full flex-col items-center justify-center px-4">
    <CrossCard class="w-full max-w-md p-6">
      <div class="flex flex-col gap-4">
        <img
          src="/sarpbc.svg"
          :alt="$t('page.home.logoAlt')"
          width="40"
          height="40"
          decoding="async"
          class="size-10"
        />

        <h1 class="text-2xl font-bold">
          <span v-if="status === 'pending'">{{ $t("page.oauthConsent.loading") }}</span>
          <span v-else>{{ $t("page.oauthConsent.title", { client: clientName }) }}</span>
        </h1>

        <p class="text-sm text-muted">
          {{ $t("page.oauthConsent.description") }}
        </p>

        <ul class="flex flex-col gap-3 border-y border-default py-4 text-sm">
          <li class="flex items-start gap-3">
            <Icon name="i-fluent-shield-checkmark-24-regular" class="mt-0.5 size-4 shrink-0" />
            <span>{{ $t("page.oauthConsent.permissions") }}</span>
          </li>
          <li class="flex items-start gap-3">
            <Icon name="i-fluent-plug-disconnected-24-regular" class="mt-0.5 size-4 shrink-0" />
            <span>{{ $t("page.oauthConsent.revoke") }}</span>
          </li>
        </ul>

        <p class="text-xs text-muted">
          {{ $t("page.oauthConsent.redirectsTo") }}
          <span class="font-mono text-highlighted">{{ redirectTarget }}</span>
        </p>
        <p v-if="user" class="text-xs text-muted">
          {{ $t("page.oauthConsent.signedInAs", { email: user.email }) }}
        </p>

        <div class="grid grid-cols-2 gap-3">
          <SButton
            variant="secondary"
            block
            :label="$t('page.oauthConsent.deny')"
            :loading="pending === 'deny'"
            :disabled="pending !== null"
            @click="decide(false)"
          />
          <SButton
            block
            :label="$t('page.oauthConsent.allow')"
            :loading="pending === 'allow'"
            :disabled="pending !== null"
            @click="decide(true)"
          />
        </div>
      </div>
    </CrossCard>
  </div>
</template>
