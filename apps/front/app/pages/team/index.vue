<script lang="ts" setup>
const { t } = useI18n();
const route = useRoute();
const { setPageSeo } = useSarpbcSeo();

const TEAMS_PER_PAGE = 52;

const offset = computed(() => parseRouteOffset(route.query.offset));

const start = computed(() => routeQueryString(route.query.start).toUpperCase());

const { data, pending, error, refresh } = await useLazyAsyncData(
  `teams-${offset.value}-${start.value}`,
  () =>
    getAllTeams({
      limit: TEAMS_PER_PAGE,
      offset: offset.value,
      start: start.value || undefined,
    }),
  {
    watch: [offset, start],
  },
);

const teams = computed(() => data.value?.teams || []);
const totalTeams = computed(() => data.value?.total || 0);

const listQuery = (pageOffset: number, letter = start.value) => ({
  offset: String(pageOffset),
  start: letter || undefined,
});

const pageTitle = computed(() =>
  start.value
    ? t("page.teams.letter.pageTitle", { letter: start.value })
    : t("page.teams.index.pageTitle", { count: totalTeams.value }),
);

setPageSeo({
  description: start.value
    ? t("page.teams.letter.description", { letter: start.value })
    : t("page.teams.index.description", { count: totalTeams.value }),
  title: start.value
    ? t("page.teams.letter.title", { letter: start.value })
    : t("page.teams.index.title"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ pageTitle }}</template>
      <template v-if="totalTeams > 0" #meta>
        <span>{{ t("page.hub.headers.teamsTotal", { count: totalTeams }) }}</span>
      </template>
    </HubPageHeader>

    <div>
      <HubLetterFilter
        :active="start"
        :to="(letter) => ({ path: $localePath('/team'), query: listQuery(0, letter) })"
      />

      <HubCard v-if="pending" aria-live="polite">
        <HubListItem v-for="index in 8" :key="index" class="gap-3">
          <SSkeleton class="size-7 shrink-0" />
          <SSkeleton class="h-3 max-w-40 flex-1" />
          <SSkeleton class="h-3 w-20" />
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.teams.index.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="teams.length > 0">
        <TeamLink v-for="team in teams" :key="team.id" :team="team" />
      </HubCard>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-shield-dismiss-24-regular"
          :title="t('page.teams.index.noTeamsFound')"
          :hint="start ? t('page.teams.letter.noTeamsStartingWith', { letter: start }) : undefined"
        />
      </HubCard>

      <HubPagination
        v-if="totalTeams > TEAMS_PER_PAGE"
        :offset="offset"
        :page-size="TEAMS_PER_PAGE"
        :total="totalTeams"
        :to="(pageOffset) => ({ path: $localePath('/team'), query: listQuery(pageOffset) })"
        class="mt-row"
      />
    </div>
  </div>
</template>
