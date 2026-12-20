<script lang="ts" setup>
import type { TournamentPlayerStatsResponse } from "@sarpbc/types";

const { stats, scope } = defineProps<{
  stats: TournamentPlayerStatsResponse | null;
  scope: PlayerHeatmapScope;
}>();

const { t } = useI18n();

const players = computed(() =>
  (stats?.players ?? [])
    .map(({ player }) => ({ label: player.name, value: player.id }))
    .toSorted((a, b) => a.label.localeCompare(b.label)),
);

const selected = ref<string | null>(null);

const player = computed(
  () => players.value.find(({ value }) => value === selected.value) ?? players.value[0] ?? null,
);

usePageOptionAgentTool({
  choose: (value) => {
    selected.value = value;
  },
  control: () => t("components.heatmap.player"),
  current: computed(() => player.value?.value ?? ""),
  options: players,
});
</script>

<template>
  <HubPanel v-if="player" :title="t('components.heatmap.title')">
    <template #actions>
      <SSelect
        :model-value="player.value"
        :items="players"
        :aria-label="t('components.heatmap.player')"
        class="w-48"
        @update:model-value="selected = String($event)"
      />
    </template>
    <StatsPlayerHeatmap :player-id="player.value" :name="player.label" :scope="scope" />
  </HubPanel>
</template>
