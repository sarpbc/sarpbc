<script lang="ts" setup>
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { streamers, pending, error, refresh } = useLiveStreamers();

setPageSeo({
  description: t("page.streamers.description"),
  title: t("page.streamers.seoTitle"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.streamers.title") }}</template>
    </HubPageHeader>

    <div>
      <HubCard v-if="pending && !streamers.length" aria-live="polite">
        <span class="sr-only">{{ t("common.loading") }}</span>
        <HubListItem v-for="index in 5" :key="index">
          <div class="flex w-full min-w-0 items-center justify-between gap-3">
            <SSkeleton class="h-3 w-32" />
            <SSkeleton class="h-3 w-8" />
          </div>
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.streamers.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="streamers.length">
        <ul>
          <li v-for="streamer in streamers" :key="streamer.login">
            <StreamerRow :streamer />
          </li>
        </ul>
      </HubCard>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-video-24-regular"
          :title="t('page.streamers.empty')"
          :hint="t('page.streamers.emptyHint')"
        />
      </HubCard>
    </div>
  </div>
</template>
