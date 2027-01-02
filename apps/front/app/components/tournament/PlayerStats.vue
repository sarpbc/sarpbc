<script lang="ts" setup>
import type { TableColumn, TableSort } from "@sarpbc/design";
import { playerPath, playerStatsPath } from "@sarpbc/utils";
import type { TournamentPlayerStats, TournamentPlayerStatsResponse } from "@sarpbc/types";

const {
  stats,
  pending,
  error,
  caption,
  emptyTitle,
  emptyHint = null,
  teamFilter,
  leaderboard,
  playerSearch = "",
  tournamentId = null,
} = defineProps<{
  stats: TournamentPlayerStatsResponse | null;
  pending: boolean;
  error: boolean;
  caption: string;
  emptyTitle: string;
  emptyHint?: string | null;
  teamFilter?: boolean;
  leaderboard?: boolean;
  playerSearch?: string;
  tournamentId?: string | null;
}>();

const emit = defineEmits<{ retry: [] }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const { displayStat, statName, statTableColumns } = useStatColumns();
const staffMode = useStaffMode();
const config = useRuntimeConfig();

const playerLink = (slug: string) =>
  leaderboard
    ? `${localePath(playerStatsPath(slug))}${playerSearch}`
    : localePath(playerPath(slug));

const unlinkedAccounts = computed(() =>
  staffMode.can("tournaments.manage") ? (stats?.unlinkedAccounts ?? 0) : 0,
);

const accountLinksUrl = computed(() =>
  tournamentId === null
    ? null
    : `${config.public.adminUrl.replace(/\/$/u, "")}/tournaments/${tournamentId}#stats-player-links`,
);

type View = "totals" | "perGame";

type SortKey = "player" | "team" | StatColumn;

const view = ref<View>("totals");

const hasRatings = computed(() => stats?.players.some((row) => row.rating !== null) ?? false);

const viewColumns = computed(() => {
  if (leaderboard) {
    return ALL_STAT_COLUMNS;
  }

  return view.value === "totals" ? TOTAL_STAT_COLUMNS : PER_GAME_STAT_COLUMNS;
});

const shownColumns = computed(() =>
  viewColumns.value.filter((column) => column !== "rating" || hasRatings.value),
);

const ALL_TEAMS = "all";

const team = ref(ALL_TEAMS);
const sort = ref<TableSort>({ desc: true, id: "rating" });

const isColumn = (id: string): id is StatColumn => {
  const columns: readonly string[] = shownColumns.value;

  return columns.includes(id);
};

const setView = (value: string) => {
  if (value !== "totals" && value !== "perGame") {
    return;
  }

  const { desc, id } = sort.value;
  const position = isColumn(id) ? shownColumns.value.indexOf(id) : -1;

  view.value = value;
  sort.value = { desc, id: shownColumns.value[position] ?? id };
};

const fallbackSort = computed<StatColumn>(() => (isColumn("goals") ? "goals" : "goalsPerGame"));

const metric = computed<StatColumn>({
  get: () => (isColumn(sort.value.id) ? sort.value.id : fallbackSort.value),
  set: (id) => {
    sort.value = { desc: true, id };
  },
});

const setMetric = (id: string) => {
  if (isColumn(id)) {
    metric.value = id;
  }
};

const metricOptions = computed(() =>
  shownColumns.value.map((column) => ({
    label: statName(column),
    value: column,
  })),
);

const viewOptions = computed(() => [
  { label: t("page.tournaments.stats.totals"), value: "totals" as const },
  { label: t("page.tournaments.stats.perGame"), value: "perGame" as const },
]);

type Team = TournamentPlayerStats["teams"][number];

const teamKey = ({ id, name }: Team) => id ?? name;

const latestTeam = (row: TournamentPlayerStats) => row.teams[0]?.name ?? "";

const teamOptions = computed(() => {
  const teams = new Map<string, string>();

  for (const row of stats?.players ?? []) {
    for (const rowTeam of row.teams) {
      teams.set(teamKey(rowTeam), rowTeam.name);
    }
  }

  return [
    { label: t("page.tournaments.stats.allTeams"), value: ALL_TEAMS },
    ...[...teams]
      .map(([teamId, label]) => ({ label, value: teamId }))
      .toSorted((a, b) => a.label.localeCompare(b.label)),
  ];
});

usePageOptionAgentTool({
  choose: (value) => {
    team.value = value;
  },
  control: () => t("page.tournaments.stats.team"),
  current: team,
  options: () => (teamFilter && teamOptions.value.length > 2 ? teamOptions.value : []),
});

usePageOptionAgentTool({
  choose: setView,
  control: () => t("page.tournaments.stats.view"),
  current: view,
  options: () => (leaderboard ? [] : viewOptions.value),
});

usePageOptionAgentTool({
  choose: setMetric,
  control: () => t("page.tournaments.stats.sortBy"),
  current: metric,
  options: metricOptions,
});

watch(
  () => stats,
  () => {
    if (!teamOptions.value.some((option) => option.value === team.value)) {
      team.value = ALL_TEAMS;
    }
  },
);

const isSortKey = (id: string): id is SortKey => id === "player" || id === "team" || isColumn(id);

const compare = (a: TournamentPlayerStats, b: TournamentPlayerStats, key: SortKey) => {
  if (key === "player") {
    return a.player.name.localeCompare(b.player.name);
  }

  if (key === "team") {
    return latestTeam(a).localeCompare(latestTeam(b));
  }

  return (statValue(a, key) ?? -1) - (statValue(b, key) ?? -1);
};

const rows = computed(() => {
  const { desc, id } = sort.value;
  const key: SortKey = isSortKey(id) ? id : fallbackSort.value;

  return (stats?.players ?? [])
    .filter(
      (row) =>
        team.value === ALL_TEAMS || row.teams.some((rowTeam) => teamKey(rowTeam) === team.value),
    )
    .toSorted(
      (a, b) => (desc ? -1 : 1) * compare(a, b, key) || a.player.name.localeCompare(b.player.name),
    );
});

const ROWS_PER_PAGE = 50;
const page = ref(1);

watch([rows, view], () => {
  page.value = 1;
});

const pageRows = computed(() =>
  rows.value.slice((page.value - 1) * ROWS_PER_PAGE, page.value * ROWS_PER_PAGE),
);

const numberFormat = computed(() => new Intl.NumberFormat(locale.value));

const listFormat = computed(() => new Intl.ListFormat(locale.value, { type: "conjunction" }));

const formerTeams = (row: TournamentPlayerStats) =>
  t("page.tournaments.stats.formerTeams", {
    teams: listFormat.value.format(row.teams.slice(1).map(({ name }) => name)),
  });

const listOnly = computed(() => (leaderboard ? "@2xl:hidden" : "@lg:hidden"));

const hasStats = computed(() => (stats?.players.length ?? 0) > 0);

const rank = (index: number) =>
  numberFormat.value.format((page.value - 1) * ROWS_PER_PAGE + index + 1);

const columns = computed<TableColumn<TournamentPlayerStats>[]>(() => [
  {
    cell: ({ row }) => rank(row.index),
    enableSorting: false,
    header: () => h("span", { class: "sr-only" }, t("page.tournaments.stats.rank")),
    id: "rank",
    meta: { align: "end" },
  },
  {
    header: t("page.tournaments.stats.player"),
    id: "player",
    meta: { fill: true, rowHeader: true },
  },
  { header: t("page.tournaments.stats.team"), id: "team", meta: { fill: !leaderboard } },
  ...statTableColumns<TournamentPlayerStats>(shownColumns.value),
]);
</script>

<template>
  <div class="@container flex w-full flex-col gap-2">
    <div
      v-if="$slots.filters || (hasStats && !leaderboard)"
      class="flex flex-wrap items-center gap-2 px-2"
    >
      <slot name="filters" />
      <SSelect
        v-if="teamFilter && hasStats && teamOptions.length > 2"
        v-model="team"
        :items="teamOptions"
        :aria-label="t('page.tournaments.stats.team')"
        class="w-48"
      />
      <STabs
        v-if="hasStats && !leaderboard"
        :model-value="view"
        :items="viewOptions"
        :ariaLabel="t('page.tournaments.stats.view')"
        class="ms-auto"
        @update:model-value="setView"
      />
    </div>

    <div
      v-if="hasStats && !pending && !error"
      class="flex items-center gap-2 px-2"
      :class="listOnly"
    >
      <SSelect
        :model-value="metric"
        :items="metricOptions"
        :aria-label="t('page.tournaments.stats.sortBy')"
        class="w-full"
        @update:model-value="setMetric"
      />
    </div>

    <HubCard v-if="pending" class="min-h-row-stack p-2">
      <div class="flex w-full flex-col gap-2">
        <SSkeleton v-for="index in 6" :key="index" class="h-row" />
      </div>
    </HubCard>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.tournaments.stats.error')" @retry="emit('retry')" />
    </HubCard>

    <HubCard v-else-if="!hasStats" class="flex min-h-row-stack h-row-grid items-center">
      <SEmptyState
        icon="i-fluent-data-bar-vertical-24-regular"
        :title="emptyTitle"
        :hint="emptyHint ?? t('page.tournaments.stats.emptyHint')"
      />
    </HubCard>

    <HubCard v-else class="flex flex-col">
      <ol class="flex flex-col" :class="listOnly" :aria-label="caption">
        <li v-for="(row, index) in pageRows" :key="row.player.id">
          <HubListItem :to="playerLink(row.player.slug)" class="min-w-0 gap-3">
            <span class="w-6 shrink-0 text-right text-sm text-muted tabular-nums">
              {{ rank(index) }}
            </span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="flex min-w-0 items-center gap-1.5">
                <FlagIcon :nationality="row.player.nationality" class="shrink-0" />
                <span class="truncate text-row text-default group-hover:text-highlighted">
                  {{ row.player.name }}
                </span>
              </span>
              <span class="flex min-w-0 gap-x-3 text-xs text-muted">
                <span v-if="row.teams[0]" class="flex min-w-0 items-center gap-1">
                  <TeamImg
                    :team-name="row.teams[0].name"
                    :logo="row.teams[0]"
                    size="xs"
                    decorative
                  />
                  <span class="truncate">{{ row.teams[0].name }}</span>
                </span>
                <span class="shrink-0">
                  {{ t("page.tournaments.stats.gamesCount", row.games) }}
                </span>
              </span>
            </span>
            <span class="shrink-0 font-medium text-highlighted tabular-nums">
              {{ displayStat(row, metric) }}
              <span class="sr-only">{{ statName(metric) }}</span>
            </span>
          </HubListItem>
        </li>
      </ol>
      <STable
        v-model:sorting="sort"
        :caption="caption"
        :columns="columns"
        :data="pageRows"
        fit
        sticky
        class="hidden"
        :class="leaderboard ? '@2xl:block' : '@lg:block'"
      >
        <template #player-cell="{ row }">
          <span class="flex min-w-0 items-center gap-2">
            <FlagIcon :nationality="row.original.player.nationality" class="shrink-0" />
            <SLink
              :to="playerLink(row.original.player.slug)"
              class="truncate text-default after:absolute after:inset-0 hover:text-highlighted"
            >
              {{ row.original.player.name }}
            </SLink>
          </span>
        </template>
        <template #team-cell="{ row }">
          <span
            v-if="row.original.teams[0]"
            class="flex min-w-0 items-center gap-1"
            :class="{ '@4xl:w-48': leaderboard }"
          >
            <StatsTeamName :team="row.original.teams[0]" :compact="leaderboard" />
            <STooltip v-if="row.original.teams.length > 1" :text="formerTeams(row.original)">
              <span
                tabindex="0"
                class="relative z-1 shrink-0 text-xs text-muted"
                :aria-label="formerTeams(row.original)"
              >
                +{{ row.original.teams.length - 1 }}
              </span>
            </STooltip>
          </span>
        </template>
      </STable>

      <div v-if="rows.length > ROWS_PER_PAGE" class="flex min-h-row items-center justify-center">
        <SPagination v-model:page="page" :total="rows.length" :items-per-page="ROWS_PER_PAGE" />
      </div>

      <div
        v-if="unlinkedAccounts > 0"
        class="flex min-h-row flex-wrap items-center justify-between gap-2 px-2"
      >
        <p class="text-xs text-muted">
          {{ t("page.tournaments.stats.unlinked", unlinkedAccounts) }}
        </p>
        <SButton
          v-if="accountLinksUrl"
          :to="accountLinksUrl"
          variant="secondary"
          size="sm"
          icon="i-fluent-link-24-regular"
        >
          {{ t("page.tournaments.stats.linkAccounts") }}
        </SButton>
      </div>
    </HubCard>
  </div>
</template>
