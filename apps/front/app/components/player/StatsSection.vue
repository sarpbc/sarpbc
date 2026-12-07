<script lang="ts" setup>
import type { TableColumn } from "@sarpbc/design";
import type {
  PlayerCareerStats,
  PlayerEventStats,
  PlayerStatCounts,
  PlayerStatLine,
} from "@sarpbc/types";
import { teamPath, tournamentEventPath } from "@sarpbc/utils";

const { playerId } = defineProps<{
  playerId: string;
}>();

const { t, locale } = useI18n();
const { period, selected, options: periodOptions, setPeriod } = useStatsPeriod();

type View = "totals" | "perGame";

type Count = keyof PlayerStatCounts;

type Column = "games" | Count | "shootingPercentage" | "goalParticipation";

const COLUMNS: readonly Column[] = [
  "games",
  "goals",
  "assists",
  "saves",
  "shots",
  "shootingPercentage",
  "demolitions",
  "goalParticipation",
];

const COUNTS: ReadonlySet<Column> = new Set<Count>([
  "goals",
  "assists",
  "saves",
  "shots",
  "demolitions",
]);

const careerHeadingId = "player-career-stats-title";
const eventsHeadingId = "player-event-stats-title";

const {
  data: stats,
  pending,
  error,
  refresh,
} = useLazyAsyncData<PlayerCareerStats | null>(
  () => `player-stats-${playerId}-${period.value}`,
  () => getPlayerStats(playerId, period.value),
  { default: () => null, watch: [period] },
);

const events = computed(() => stats.value?.events ?? []);
const career = computed(() => stats.value?.career ?? null);
const hasStats = computed(() => (career.value?.games ?? 0) > 0);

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
  () => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1, style: "percent" }),
);

const percent = (value: number | null) =>
  value === null ? "–" : percentFormat.value.format(value / 100);

const display = (line: PlayerStatLine, column: Column, lineView: View) => {
  switch (column) {
    case "games": {
      return numberFormat.value.format(line.games);
    }

    case "shootingPercentage":
    case "goalParticipation": {
      return percent(line[column]);
    }

    case "goals":
    case "assists":
    case "saves":
    case "shots":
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

const careerRows = computed(() => {
  const line = career.value;

  return line === null
    ? []
    : COLUMNS.map((column) => ({
        id: column,
        label: t(`page.tournaments.stats.metric.${column}`),
        perGame: COUNTS.has(column) ? display(line, column, "perGame") : null,
        total: display(line, column, "totals"),
      }));
});

const columns = computed<TableColumn<PlayerEventStats>[]>(() => [
  { header: t("page.player.slug.stats.event"), id: "event", meta: { rowHeader: true } },
  { header: t("page.tournaments.stats.team"), id: "team" },
  ...COLUMNS.map<TableColumn<PlayerEventStats>>((column) => ({
    cell: ({ row }) => display(row.original, column, view.value),
    header: () =>
      h(
        "abbr",
        {
          "aria-label": t(`page.tournaments.stats.columns.${column}.label`),
          class: "no-underline",
          title: t(`page.tournaments.stats.columns.${column}.label`),
        },
        t(`page.tournaments.stats.columns.${column}.short`),
      ),
    id: column,
    meta: { align: "end" },
  })),
]);
</script>

<template>
  <section :aria-labelledby="careerHeadingId">
    <HubRail>
      <template #caption>
        <div class="flex w-full items-end justify-between gap-2">
          <h2 :id="careerHeadingId">
            {{ t("page.player.slug.stats.career") }}
          </h2>
          <SSelect
            :model-value="selected"
            :items="periodOptions"
            :aria-label="t('common.statsPeriod.label')"
            class="w-40"
            @update:model-value="setPeriod(String($event))"
          />
        </div>
      </template>

      <HubCard v-if="pending" aria-live="polite">
        <HubListItem v-for="index in 8" :key="index" class="justify-between gap-4">
          <SSkeleton class="h-3.5 w-32" />
          <SSkeleton class="h-3.5 w-16" />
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
        <HubListItem class="justify-end gap-4" aria-hidden="true">
          <span class="w-20 text-right text-xs text-muted">
            {{ t("page.tournaments.stats.totals") }}
          </span>
          <span class="w-20 text-right text-xs text-muted">
            {{ t("page.tournaments.stats.perGame") }}
          </span>
        </HubListItem>
        <dl>
          <HubListItem v-for="row in careerRows" :key="row.id" class="gap-4">
            <dt class="min-w-0 flex-1 truncate text-sm text-muted">{{ row.label }}</dt>
            <dd class="w-20 text-right text-sm font-medium text-highlighted tabular-nums">
              {{ row.total }}
            </dd>
            <dd class="w-20 text-right text-sm text-muted tabular-nums">
              <template v-if="row.perGame !== null">
                {{ row.perGame }}
                <span class="sr-only">{{ t("page.tournaments.stats.perGame") }}</span>
              </template>
            </dd>
          </HubListItem>
        </dl>
      </HubCard>
    </HubRail>
  </section>

  <section v-if="!pending && !error && events.length > 0" :aria-labelledby="eventsHeadingId">
    <HubRail>
      <template #caption>
        <div class="flex w-full items-end justify-between gap-2">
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
        >
          <template #event-cell="{ row }">
            <SLink
              :to="$localePath(tournamentEventPath(row.original.event.slug))"
              class="block max-w-56 truncate"
            >
              {{ row.original.event.name }}
            </SLink>
          </template>
          <template #team-cell="{ row }">
            <span v-if="row.original.teams[0]" class="block max-w-40 truncate">
              <SLink
                v-if="row.original.teams[0].slug"
                :to="$localePath(teamPath(row.original.teams[0].slug))"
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
