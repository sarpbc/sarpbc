<script lang="ts" setup>
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

const currentYear = new Date().getUTCFullYear();
const { controls, filter, hasCustomDates, update } = useStatsFilter(currentYear);
const { control: minGamesControl, minGames } = useStatsMinGames();

const {
  data: stats,
  pending,
  error,
  refresh,
} = await useAsyncData(
  () => `player-stats-leaderboard-${statsFilterKey(filter.value)}-${minGames.value}`,
  () => getPlayerStatsLeaderboard(filter.value, minGames.value),
  { default: () => null, watch: [filter, minGames] },
);

setPageSeo({
  description: t("page.stats.seo.description"),
  title: t("page.stats.seo.title"),
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.stats.title") }}</template>
      <template v-if="stats && stats.games > 0" #meta>
        <span>{{ t("page.stats.games", { count: stats.games }) }}</span>
      </template>
    </HubPageHeader>

    <StatsFilters
      :period="controls.period"
      :venue="controls.venue"
      :menu="[controls.format, minGamesControl]"
      :filter="filter"
      :custom-dates="hasCustomDates"
      team-filter
      @change="update"
    />

    <TournamentPlayerStats
      :stats="stats"
      :pending="pending"
      :error="Boolean(error)"
      :caption="t('page.stats.caption')"
      :empty-title="t('page.stats.empty')"
      :empty-hint="t('page.stats.emptyHint')"
      leaderboard
      :player-search="playerStatsSearch(filter, currentYear)"
      @retry="refresh()"
    />
  </div>
</template>
