<script lang="ts" setup>
const { playerId, name, scope } = defineProps<{
  playerId: string;
  name: string;
  scope: PlayerHeatmapScope;
}>();

const { t } = useI18n();

const {
  data: heatmap,
  pending,
  error,
  refresh,
} = useLazyAsyncData(
  () => `player-heatmap-${playerId}-${heatmapScopeKey(scope)}`,
  () => getPlayerHeatmap(playerId, scope),
  { default: () => null, watch: [() => playerId, () => heatmapScopeKey(scope)] },
);
</script>

<template>
  <div v-if="pending && !heatmap" class="flex flex-col gap-2 p-2" aria-live="polite">
    <span class="sr-only">{{ t("components.heatmap.loading") }}</span>
    <SSkeleton class="aspect-[32/25] w-full max-w-sm" />
  </div>
  <SErrorState v-else-if="error" :message="t('components.heatmap.error')" @retry="refresh()" />
  <SEmptyState
    v-else-if="!heatmap?.heatmap"
    icon="i-fluent-location-24-regular"
    :title="t('components.heatmap.empty')"
    :hint="t('components.heatmap.emptyHint')"
  />
  <div v-else class="flex flex-col gap-2 p-2">
    <p class="text-xs text-muted">{{ t("components.heatmap.orientation") }}</p>
    <StatsHeatmap :heatmap="heatmap.heatmap" :name="name" class="max-w-sm" />
    <p class="text-xs text-muted">{{ t("components.heatmap.games", heatmap.games) }}</p>
  </div>
</template>
