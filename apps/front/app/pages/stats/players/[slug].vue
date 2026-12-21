<script lang="ts" setup>
import { OVERALL_STATS_MIN_GAMES } from "@sarpbc/types";
import { playerStatsPath, teamPath } from "@sarpbc/utils";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs } = useStructuredData();
const route = useRoute();
const localePath = useLocalePath();

const slug = computed(() => String(route.params.slug));

const { data: player, error: playerError } = await useAsyncData(
  () => `player-slug-${slug.value}`,
  () => getPlayerFromSlug(slug.value),
  { watch: [slug] },
);

if (!player.value) {
  throwEntityLoadError(playerError.value, {
    failed: t("page.player.slug.failedToLoadPlayerData"),
    notFound: t("page.player.slug.playerNotFound"),
  });
}

if (player.value && player.value.slug !== slug.value) {
  await redirectToCanonical(route, localePath(playerStatsPath(player.value.slug)));
}

const loadedPlayer = player.value;
const currentPlayer = computed(() => player.value ?? loadedPlayer);
const playerId = computed(() => currentPlayer.value.id);

const { controls, filter, hasCustomDates, update } = useStatsFilter("all");

const {
  data: stats,
  pending,
  error,
  refresh,
} = await useAsyncData(
  () => `player-stats-${playerId.value}-${statsFilterKey(filter.value)}`,
  () => getPlayerStats(playerId.value, filter.value),
  { default: () => null, watch: [filter] },
);

const { tabItems } = usePlayerTabs(() => currentPlayer.value.slug, true);

setPageSeo({
  description: () => t("page.stats.player.seo.description", { name: currentPlayer.value.name }),
  image: currentPlayer.value.imageUrl || undefined,
  indexable: () => (stats.value?.career.games ?? 0) >= OVERALL_STATS_MIN_GAMES,
  title: () => t("page.stats.player.seo.title", { name: currentPlayer.value.name }),
});

setBreadcrumbs(() => [
  { name: t("page.stats.title"), unlocalizedPath: "/stats/players" },
  { name: currentPlayer.value.name, unlocalizedPath: playerStatsPath(currentPlayer.value.slug) },
]);
</script>

<template>
  <div class="flex w-full min-w-0 flex-col gap-4">
    <HubPageHeader>
      <template #title>
        {{ t("page.stats.player.title", { name: currentPlayer.name }) }}
      </template>
      <template v-if="currentPlayer.team" #meta>
        <SLink :to="$localePath(teamPath(currentPlayer.team.slug))">
          {{ currentPlayer.team.name }}
        </SLink>
      </template>
    </HubPageHeader>

    <HubTabNav :items="tabItems" :ariaLabel="t('page.player.slug.tabsLabel')" />

    <StatsFilters
      :period="controls.period"
      :venue="controls.venue"
      :menu="[controls.format]"
      :filter="filter"
      :custom-dates="hasCustomDates"
      @change="update"
    />

    <PlayerStatsSection
      :player-id="playerId"
      :player-name="currentPlayer.name"
      :stats="stats"
      :filter="filter"
      :pending="pending"
      :error="Boolean(error)"
      @retry="refresh()"
    />
  </div>
</template>
