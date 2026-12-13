<script setup lang="ts">
import type { NuxtError } from "#app";

const { error } = defineProps<{ error: NuxtError }>();

const { t } = useI18n();
const localePath = useLocalePath();

const status = computed(() => error.statusCode ?? 500);
const notFound = computed(() => status.value === 404);

const heading = computed(() =>
  notFound.value ? t("common.errorPage.notFound") : t("common.errorPage.error"),
);

const message = computed(() => {
  if (notFound.value) {
    return t("common.errorPage.notFoundMessage");
  }

  return status.value >= 500
    ? t("common.errorPage.serverErrorMessage")
    : t("common.errorPage.errorMessage");
});

const sections = computed(() => [
  { label: t("general.news"), path: "/" },
  { label: t("general.matches"), path: "/matches" },
  { label: t("general.results"), path: "/results" },
  { label: t("general.tournaments"), path: "/tournaments" },
  { label: t("general.teams"), path: "/team" },
  { label: t("general.players"), path: "/player" },
]);

const leave = (path: string) => clearError({ redirect: localePath(path) });

const retry = () => {
  window.location.reload();
};

useHead({ title: heading });
</script>

<template>
  <NuxtLayout name="marketing">
    <!-- design-token: the error page centers in the viewport, outside the hub row grid -->
    <section
      class="flex min-h-[60svh] flex-col items-center justify-center text-center"
      aria-labelledby="error-title"
    >
      <p class="font-mono text-sm text-muted tabular-nums">
        <span aria-hidden="true">{{ status }}</span>
        <span class="sr-only">{{ t("common.errorPage.statusLabel", { code: status }) }}</span>
      </p>
      <h1
        id="error-title"
        class="mt-6 text-2xl font-medium tracking-tight text-balance text-highlighted sm:text-3xl"
      >
        {{ heading }}
      </h1>
      <p class="mt-3 max-w-md text-base text-pretty text-muted">{{ message }}</p>

      <div class="mt-8 flex flex-wrap items-center justify-center gap-2">
        <SButton
          variant="primary"
          icon="i-fluent-home-24-regular"
          :label="t('common.errorPage.backHome')"
          @click="leave('/')"
        />
        <SButton
          v-if="!notFound"
          variant="secondary"
          icon="i-fluent-arrow-clockwise-24-regular"
          :label="t('common.retry')"
          @click="retry"
        />
      </div>

      <nav
        v-if="notFound"
        class="mt-10 flex flex-wrap items-center justify-center gap-1"
        :aria-label="t('common.errorPage.explore')"
      >
        <SButton
          v-for="section in sections"
          :key="section.path"
          variant="tertiary"
          size="sm"
          :label="section.label"
          @click="leave(section.path)"
        />
      </nav>

      <i18n-t
        keypath="common.errorPage.searchHint"
        tag="p"
        scope="global"
        class="mt-6 hidden items-center gap-1 text-xs text-muted md:flex"
      >
        <template #key>
          <SKbd value="/" size="sm" />
        </template>
      </i18n-t>
    </section>
  </NuxtLayout>
</template>
