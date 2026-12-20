<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type {
  PlayerCareerStats,
  PlayerEventStats,
  PlayerStatCounts,
  PlayerStatLine,
} from "@sarpbc/types";
import { teamPath, tournamentEventPath } from "@sarpbc/utils";

const { playerId, playerName } = defineProps<{
  playerId: string;
  playerName: string;
}>();

const { t, locale } = useI18n();
const { controls, filter } = useStatsFilter();

type View = "totals" | "perGame";

type Count = Exclude<keyof PlayerStatCounts, "shots">;

type Column = "rating" | "games" | Count | "goalParticipation";

const STAT_COLUMNS: readonly Column[] = [
  "games",
  "goals",
  "assists",
  "saves",
  "demolitions",
  "goalParticipation",
];

const COUNTS: ReadonlySet<Column> = new Set<Count>(["goals", "assists", "saves", "demolitions"]);

const VIEWS: readonly View[] = ["totals", "perGame"];

const careerHeadingId = "player-career-stats-title";
const heatmapHeadingId = "player-heatmap-title";
const eventsHeadingId = "player-event-stats-title";

const {
  data: stats,
  pending,
  error,
  refresh,
} = useLazyAsyncData<PlayerCareerStats | null>(
  () => `player-stats-${playerId}-${statsFilterKey(filter.value)}`,
  () => getPlayerStats(playerId, filter.value),
  { default: () => null, watch: [filter] },
);

const events = computed(() => stats.value?.events ?? []);
const career = computed(() => stats.value?.career ?? null);
const hasStats = computed(() => (career.value?.games ?? 0) > 0);

const shownColumns = computed<readonly Column[]>(() =>
  (career.value?.rating ?? null) === null ? STAT_COLUMNS : ["rating", ...STAT_COLUMNS],
);

const view = ref<View>("totals");

const setView = (value: string | number) => {
  if (value === "totals" || value === "perGame") {
    view.value = value;
  }
};

const viewOptions = computed(() => [
  { label: t("page.tournaments.stats.totals"), value: "totals" as const },
  { label: t("page.tournaments.stats.perGame"), value: "perGame" as const },
]);

usePageOptionAgentTool({
  choose: setView,
  control: () => t("page.tournaments.stats.view"),
  current: view,
  options: () => (hasStats.value ? viewOptions.value : []),
});

const numberFormat = computed(() => new Intl.NumberFormat(locale.value));

const averageFormat = computed(
  () => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
);

const percentFormat = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      maximumFractionDigits: 1,
      minimumFractionDigits: 1,
      style: "percent",
    }),
);

const percent = (value: number | null) =>
  value === null ? "–" : percentFormat.value.format(value / 100);

const display = (line: PlayerStatLine, column: Column, lineView: View) => {
  switch (column) {
    case "games": {
      return numberFormat.value.format(line.games);
    }

    case "rating": {
      return line.rating === null ? "–" : averageFormat.value.format(line.rating);
    }

    case "goalParticipation": {
      return percent(line[column]);
    }

    case "goals":
    case "assists":
    case "saves":
    case "demolitions": {
      return lineView === "totals"
        ? numberFormat.value.format(line.totals[column])
        : averageFormat.value.format(line.perGame[column]);
    }

    default: {
      const unreachable: never = column;

      return unreachable;
    }
  }
};

const statHeader = (column: Column) => () =>
  h(
    "abbr",
    {
      "aria-label": t(`page.tournaments.stats.columns.${column}.label`),
      class: "no-underline",
      title: t(`page.tournaments.stats.columns.${column}.label`),
    },
    t(`page.tournaments.stats.columns.${column}.short`),
  );

interface CareerRow {
  line: PlayerStatLine;
  view: View;
}

const careerRows = computed<CareerRow[]>(() => {
  const line = career.value;

  return line === null ? [] : VIEWS.map((lineView) => ({ line, view: lineView }));
});

const careerColumns = computed<TableColumn<CareerRow>[]>(() => [
  {
    cell: ({ row }) => t(`page.tournaments.stats.${row.original.view}`),
    header: () => h("span", { class: "sr-only" }, t("page.player.slug.stats.career")),
    id: "view",
    meta: { fill: true, rowHeader: true },
  },
  ...shownColumns.value.map<TableColumn<CareerRow>>((column) => ({
    cell: ({ row }) =>
      row.original.view === "totals" || COUNTS.has(column)
        ? display(row.original.line, column, row.original.view)
        : "",
    header: statHeader(column),
    id: column,
    meta: { align: "end" },
  })),
]);

const columns = computed<TableColumn<PlayerEventStats>[]>(() => [
  { header: t("page.player.slug.stats.event"), id: "event", meta: { fill: true, rowHeader: true } },
  { header: t("page.tournaments.stats.team"), id: "team" },
  ...shownColumns.value.map<TableColumn<PlayerEventStats>>((column) => ({
    cell: ({ row }) => display(row.original, column, view.value),
    header: statHeader(column),
    id: column,
    meta: { align: "end" },
  })),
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

      <StatsFilters :controls="controls" class="px-2 pb-2" />

      <HubCard v-if="pending" aria-live="polite">
        <HubListItem v-for="index in 3" :key="index" class="justify-between gap-4">
          <SSkeleton class="h-3.5 w-32" />
          <SSkeleton class="h-3.5 w-64" />
        </HubListItem>
      </HubCard>

      <HubCard v-else-if="error">
        <SErrorState :message="t('page.player.slug.stats.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="!hasStats" class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-data-bar-vertical-24-regular"
          :title="t('page.player.slug.stats.empty')"
          :hint="t('page.tournaments.stats.emptyHint')"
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
        <div class="flex w-full items-center justify-between gap-2 pe-2">
          <h2 :id="eventsHeadingId">
            {{ t("page.player.slug.stats.byEvent") }}
          </h2>
          <STabs
            variant="subtle"
            :model-value="view"
            :items="viewOptions"
            :ariaLabel="t('page.tournaments.stats.view')"
            @update:model-value="setView"
          />
        </div>
      </template>

      <HubCard>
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
            <span v-if="row.original.teams[0]" class="block truncate">
              <SLink
                v-if="row.original.teams[0].slug"
                :to="$localePath(teamPath(row.original.teams[0].slug))"
                class="relative z-1"
              >
                {{ row.original.teams[0].name }}
              </SLink>
              <span v-else class="text-muted">{{ row.original.teams[0].name }}</span>
            </span>
          </template>
        </STable>
      </HubCard>
    </HubRail>
  </section>
</template>
