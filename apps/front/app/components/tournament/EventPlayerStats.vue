<script lang="ts" setup>
import type { TournamentDetail } from "@sarpbc/types";

const { eventId, eventSlug, stages } = defineProps<{
  eventId: string;
  eventSlug: string;
  stages: TournamentDetail[];
}>();

const { t } = useI18n();

const ALL_STAGES = "all";
const stage = ref(ALL_STAGES);

const stageOptions = computed(() => [
  { label: t("page.tournaments.stats.allStages"), value: ALL_STAGES },
  ...stages.map(({ id, name }) => ({ label: name, value: id })),
]);

usePageOptionAgentTool({
  choose: (value) => {
    stage.value = value;
  },
  control: () => t("page.tournaments.stats.stage"),
  current: stage,
  options: stageOptions,
});

const tournamentId = computed(() => {
  if (stage.value !== ALL_STAGES) {
    return stage.value;
  }

  return stages.length === 1 ? (stages[0]?.id ?? null) : null;
});

const {
  data: stats,
  pending,
  error,
  refresh,
} = await useAsyncData(
  () => `event-player-stats-${eventSlug}-${stage.value}`,
  () =>
    stage.value === ALL_STAGES
      ? getEventPlayerStats(eventSlug)
      : getTournamentPlayerStats(stage.value),
  {
    default: () => null,
    watch: [stage],
  },
);

const heatmapScope = computed(() =>
  stage.value === ALL_STAGES ? { event: eventId } : { stage: stage.value },
);
</script>

<template>
  <div class="flex w-full flex-col gap-4">
    <TournamentPlayerStats
      :stats="stats"
      :pending="pending"
      :error="Boolean(error)"
      :caption="$t('page.tournaments.stats.caption')"
      :empty-title="$t('page.tournaments.stats.empty')"
      :tournament-id="tournamentId"
      team-filter
      @retry="refresh()"
    >
      <template v-if="stages.length > 1" #filters>
        <SSelect
          v-model="stage"
          :items="stageOptions"
          :aria-label="t('page.tournaments.stats.stage')"
          class="w-48"
        />
      </template>
    </TournamentPlayerStats>
    <TournamentPlayerHeatmap :stats="stats" :scope="heatmapScope" />
  </div>
</template>
