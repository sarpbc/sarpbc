<script lang="ts" setup>
const { t } = useI18n();
const route = useRoute();
const { setPageSeo } = useSarpbcSeo();

const PLAYERS_PER_PAGE = 52;

const offset = computed(() => parseRouteOffset(route.query.offset));

const start = computed(() => routeQueryString(route.query.start).toUpperCase());

const { data, pending, error, refresh } = useAsyncData(
  () => `players-${offset.value}-${start.value}`,
  () =>
    getAllPlayers({
      limit: PLAYERS_PER_PAGE,
      offset: offset.value,
      start: start.value || undefined,
    }),
  {
    default: () => ({ players: [], total: 0 }),
    watch: [offset, start],
  },
);

const players = computed(() => data.value.players);
const totalPlayers = computed(() => data.value.total);

const listQuery = (pageOffset: number, letter = start.value) => ({
  offset: String(pageOffset),
  start: letter || undefined,
});

const pageTitle = computed(() =>
  start.value
    ? t("page.players.letter.pageTitle", { letter: start.value })
    : t("page.players.index.pageTitle"),
);

setPageSeo({
  description: start.value
    ? t("page.players.letter.description", { letter: start.value })
    : t("page.players.index.description", { count: totalPlayers.value }),
  title: start.value
    ? t("page.players.letter.title", { letter: start.value })
    : t("page.players.index.title"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ pageTitle }}</template>
      <template v-if="totalPlayers > 0" #meta>
        <span>{{ t("page.hub.headers.playersTotal", { count: totalPlayers }) }}</span>
      </template>
    </HubPageHeader>

    <div>
      <HubLetterFilter
        :active="start"
        :to="(letter) => ({ path: $localePath('/player'), query: listQuery(0, letter) })"
      />

      <HubCard v-if="pending" aria-live="polite">
        <HubListItem v-for="index in 8" :key="index" class="gap-3">
          <SSkeleton class="size-7 shrink-0" />
          <SSkeleton class="h-3 max-w-40 flex-1" />
          <SSkeleton class="h-3 w-20" />
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.players.index.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="players.length > 0">
        <PlayerLink v-for="player in players" :key="player.id" :player="player" />
      </HubCard>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-person-delete-24-regular"
          :title="t('page.players.index.noPlayersFound')"
          :hint="
            start ? t('page.players.letter.noPlayersStartingWith', { letter: start }) : undefined
          "
        />
      </HubCard>

      <HubPagination
        v-if="totalPlayers > PLAYERS_PER_PAGE"
        :offset="offset"
        :page-size="PLAYERS_PER_PAGE"
        :total="totalPlayers"
        :to="(pageOffset) => ({ path: $localePath('/player'), query: listQuery(pageOffset) })"
        class="mt-row"
      />
    </div>
  </div>
</template>
