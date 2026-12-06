<script lang="ts" setup>
const { kind } = defineProps<{
  kind: "schedule" | "results";
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const { data, pending, error, refresh, offset } = useMatchListPage(kind);

const matches = computed(() => data.value?.matches ?? []);
const total = computed(() => data.value?.total ?? 0);

const liveMatchIds = computed(() =>
  data.value?.liveMatchIds ? new Set(data.value.liveMatchIds) : null,
);

const copy = computed(() =>
  kind === "schedule"
    ? {
        basePath: "/matches",
        emptyHint: t("page.matches.empty.upcomingHint"),
        emptyIcon: "i-fluent-calendar-clock-24-regular",
        emptyTitle: t("page.matches.empty.upcoming"),
        error: t("page.matches.error"),
        otherLabel: t("page.matches.empty.viewResults"),
        otherPath: "/results",
        title: t("page.matches.title"),
      }
    : {
        basePath: "/results",
        emptyHint: t("page.results.empty.hint"),
        emptyIcon: "i-fluent-trophy-24-regular",
        emptyTitle: t("page.results.empty.title"),
        error: t("page.results.error"),
        otherLabel: t("page.results.empty.viewMatches"),
        otherPath: "/matches",
        title: t("page.results.title"),
      },
);
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ copy.title }}</template>
    </HubPageHeader>

    <div>
      <HubCard v-if="pending" class="flex flex-col" aria-live="polite">
        <HubListItem
          v-for="index in 20"
          :key="index"
          size="default"
          :class="kind === 'results' ? 'min-w-0' : undefined"
        >
          <div
            v-if="kind === 'results'"
            class="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
          >
            <SSkeleton class="h-3 max-w-32" />
            <SSkeleton class="h-3 w-4 justify-self-end" />
            <SSkeleton class="h-3 max-w-28" />
            <SSkeleton class="h-3 w-4 justify-self-end" />
          </div>
          <div v-else class="grid w-full grid-cols-3 items-center">
            <div class="col-span-2 flex flex-col gap-0.5">
              <SSkeleton class="h-3 w-24" />
              <SSkeleton class="h-3 w-28" />
            </div>
            <div class="col-span-1 flex justify-end">
              <SSkeleton class="h-3 w-10" />
            </div>
          </div>
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="copy.error" @retry="refresh()" />
      </HubCard>

      <template v-else-if="matches.length > 0">
        <MatchListGroup
          :matches="matches"
          :variant="kind === 'schedule' ? 'upcoming' : 'result'"
          :live-match-ids="liveMatchIds"
          :discovery-source="kind === 'schedule' ? 'matches_list' : 'results_list'"
        />

        <HubPagination
          v-if="total > MATCH_LIST_PAGE_SIZE"
          :offset="offset"
          :page-size="MATCH_LIST_PAGE_SIZE"
          :total="total"
          :to="
            (pageOffset) => ({
              path: localePath(copy.basePath),
              query: offsetPageQuery(pageOffset),
            })
          "
          class="mt-row"
        />
      </template>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState :icon="copy.emptyIcon" :title="copy.emptyTitle" :hint="copy.emptyHint">
          <SButton :to="localePath('/tournaments')">
            {{ t("page.matches.empty.viewTournaments") }}
          </SButton>
          <SButton variant="secondary" :to="localePath(copy.otherPath)">
            {{ copy.otherLabel }}
          </SButton>
        </SEmptyState>
      </HubCard>
    </div>
  </div>
</template>
