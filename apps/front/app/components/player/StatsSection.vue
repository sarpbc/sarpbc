<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type {
  PlayerCareerStats,
  PlayerEventStats,
  PlayerStatLine,
  StatsFilter,
} from "@sarpbc/types";
import { tournamentEventPath } from "@sarpbc/utils";

const { playerId, playerName, stats, filter, pending, error } = defineProps<{
  playerId: string;
  playerName: string;
  stats: PlayerCareerStats | null;
  filter: StatsFilter;
  pending: boolean;
  error: boolean;
}>();

const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();
const { displayStat, statHeader, statTableColumns } = useStatColumns();

type View = "totals" | "perGame";

const careerHeadingId = "player-career-stats-title";
const heatmapHeadingId = "player-heatmap-title";
const eventsHeadingId = "player-event-stats-title";

const events = computed(() => stats?.events ?? []);
const career = computed(() => stats?.career ?? null);
const hasStats = computed(() => (career.value?.games ?? 0) > 0);

const hasRating = computed(() => (career.value?.rating ?? null) !== null);

const rated = (columns: readonly StatColumn[]) =>
  columns.filter((column) => column !== "rating" || hasRating.value);

interface CareerRow {
  line: PlayerStatLine;
  view: View;
}

const careerRows = computed<CareerRow[]>(() => {
  const line = career.value;

  return line === null
    ? []
    : [
        { line, view: "totals" },
        { line, view: "perGame" },
      ];
});

const careerColumns = computed<TableColumn<CareerRow>[]>(() => [
  {
    cell: ({ row }) => t(`page.tournaments.stats.${row.original.view}`),
    header: () => h("span", { class: "sr-only" }, t("page.player.slug.stats.career")),
    id: "view",
    meta: { fill: true, rowHeader: true },
  },
  ...rated(CAREER_STAT_COLUMNS).map<TableColumn<CareerRow>>((column) => ({
    cell: ({ row }) => {
      const shown = row.original.view === "totals" ? column : perGameColumn(column);

      return shown === null ? null : displayStat(row.original.line, shown);
    },
    header: statHeader(column),
    id: column,
    meta: { align: "end" },
  })),
]);

const columns = computed<TableColumn<PlayerEventStats>[]>(() => [
  { header: t("page.player.slug.stats.event"), id: "event", meta: { fill: true, rowHeader: true } },
  { header: t("page.tournaments.stats.team"), id: "team" },
  ...statTableColumns<PlayerEventStats>(rated(ALL_STAT_COLUMNS)),
]);
</script>

<template>
  <section :aria-labelledby="careerHeadingId">
    <HubRail>
      <template #caption>
        <h2 :id="careerHeadingId">
          {{ t("page.player.slug.stats.career") }}
        </h2>
      </template>

      <HubCard v-if="pending" aria-live="polite">
        <HubListItem v-for="index in 3" :key="index" class="justify-between gap-4">
          <SSkeleton class="h-3.5 w-32" />
          <SSkeleton class="h-3.5 w-64" />
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error">
        <SErrorState :message="t('page.player.slug.stats.error')" @retry="emit('retry')" />
      </HubCard>

      <HubCard v-else-if="!hasStats" class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-data-bar-vertical-24-regular"
          :title="t('page.player.slug.stats.empty')"
        />
      </HubCard>

      <HubCard v-else>
        <STable
          :caption="t('page.player.slug.stats.careerCaption')"
          :columns="careerColumns"
          :data="careerRows"
          fit
        />
      </HubCard>
    </HubRail>
  </section>

  <section v-if="hasStats" :aria-labelledby="heatmapHeadingId">
    <HubRail>
      <template #caption>
        <h2 :id="heatmapHeadingId">{{ t("components.heatmap.title") }}</h2>
      </template>
      <HubCard>
        <StatsPlayerHeatmap :player-id="playerId" :name="playerName" :scope="{ filter }" />
      </HubCard>
    </HubRail>
  </section>
  <section v-if="!pending && !error && events.length > 0" :aria-labelledby="eventsHeadingId">
    <HubRail>
      <template #caption>
        <h2 :id="eventsHeadingId">
          {{ t("page.player.slug.stats.byEvent") }}
        </h2>
      </template>

      <HubCard class="@container">
        <STable
          :caption="t('page.player.slug.stats.byEventCaption')"
          :columns="columns"
          :data="events"
          fit
        >
          <template #event-cell="{ row }">
            <SLink
              :to="$localePath(tournamentEventPath(row.original.event.slug))"
              :title="row.original.event.name"
              class="block truncate text-default after:absolute after:inset-0 hover:text-highlighted"
            >
              {{ row.original.event.name }}
            </SLink>
          </template>
          <template #team-cell="{ row }">
            <StatsTeamName v-if="row.original.teams[0]" :team="row.original.teams[0]" compact />
          </template>
        </STable>
      </HubCard>
    </HubRail>
  </section>
</template>
