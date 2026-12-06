<script lang="ts" setup>
import { playerPath, staffPath } from "@sarpbc/utils";
import type { RosterStint, RosterTimelineRow, TeamRosterTimeline } from "~/types/roster";

const {
  timeline,
  pending = false,
  hasError = false,
} = defineProps<{
  timeline: TeamRosterTimeline | null;
  pending?: boolean;
  hasError?: boolean;
}>();

const emit = defineEmits<{
  retry: [];
}>();

const { t, locale } = useI18n();
const localePath = useLocalePath();

const monthYear = computed(() => monthYearFormatter(locale.value));

const span = computed(() => (timeline ? Math.max(timeline.endMs - timeline.startMs, 1) : 1));

const percent = (ms: number) => (timeline ? ((ms - timeline.startMs) / span.value) * 100 : 0);

const years = computed(() => {
  if (!timeline) {
    return [];
  }

  const first = new Date(timeline.startMs).getUTCFullYear() + 1;
  const last = new Date(timeline.endMs).getUTCFullYear();

  return Array.from({ length: Math.max(last - first + 1, 0) }, (_, index) => {
    const year = first + index;

    return { left: percent(Date.UTC(year, 0, 1)), year };
  });
});

const groups = computed(() =>
  timeline
    ? [
        { key: "players", rows: timeline.players, staff: false },
        { key: "staff", rows: timeline.staff, staff: true },
      ].filter((group) => group.rows.length > 0)
    : [],
);

const hasBench = computed(
  () =>
    timeline?.players.some((row) => row.stints.some((stint) => stint.role !== "active")) ?? false,
);

const barStyle = (stint: RosterStint) => {
  const left = percent(stint.startMs);
  const right = percent(stint.endMs ?? timeline?.endMs ?? stint.startMs);

  return { left: `${left}%`, width: `max(${right - left}%, 0.25rem)` };
};

const barClass = (stint: RosterStint, staff: boolean) => {
  if (staff) {
    return "bg-violet-solid";
  }

  return stint.role === "active" ? "bg-blue-solid" : "bg-blue-solid/40";
};

const DAY_MS = 86_400_000;

interface Period {
  startMs: number;
  endMs: number | null;
}

const periods = (stints: readonly RosterStint[]) => {
  const merged: Period[] = [];

  for (const stint of stints) {
    const last = merged.at(-1);

    if (last && last.endMs !== null && stint.startMs - last.endMs <= DAY_MS) {
      last.endMs = stint.endMs === null ? null : Math.max(last.endMs, stint.endMs);
    } else {
      merged.push({ endMs: stint.endMs, startMs: stint.startMs });
    }
  }

  return merged;
};

const periodLabel = ({ startMs, endMs }: Period) => {
  const start = monthYear.value.format(new Date(startMs));

  return endMs === null
    ? t("page.team.slug.rosterHistory.since", { date: start })
    : t("page.team.slug.rosterHistory.range", {
        end: monthYear.value.format(new Date(endMs)),
        start,
      });
};

const rowLabel = (row: RosterTimelineRow) => periods(row.stints).map(periodLabel).join(", ");

const profilePath = (row: RosterTimelineRow, staff: boolean) =>
  localePath(staff ? staffPath(row.slug) : playerPath(row.slug));
</script>

<template>
  <div v-if="pending" class="flex flex-col gap-2" aria-live="polite">
    <span class="sr-only">{{ t("page.team.slug.rosterHistory.loading") }}</span>
    <div v-for="index in 5" :key="index" class="flex h-row items-center gap-4 px-2">
      <SSkeleton class="h-4 w-40 shrink-0" />
      <SSkeleton class="h-2 flex-1 rounded-full" />
    </div>
  </div>

  <HubCard v-else-if="hasError">
    <SErrorState :message="t('page.team.slug.rosterHistory.error')" @retry="emit('retry')" />
  </HubCard>

  <HubCard v-else-if="!timeline">
    <SEmptyState
      icon="i-fluent-people-team-24-regular"
      :title="t('page.team.slug.rosterHistory.empty')"
      :hint="t('page.team.slug.rosterHistory.emptyHint')"
    />
  </HubCard>

  <div v-else class="flex flex-col gap-12">
    <section
      v-for="group in groups"
      :key="group.key"
      :aria-labelledby="`team-roster-${group.key}-title`"
    >
      <HubRail>
        <template #caption>
          <h2 :id="`team-roster-${group.key}-title`">
            {{ t(`page.team.slug.rosterHistory.${group.key}`) }}
          </h2>
        </template>

        <div class="flex flex-col">
          <div class="flex h-row-dense items-end px-2" aria-hidden="true">
            <div class="hidden w-54 shrink-0 sm:block" />
            <div class="relative h-full flex-1">
              <span
                v-for="(tick, index) in years"
                :key="tick.year"
                class="absolute bottom-1 -translate-x-1/2 text-xs text-muted tabular-nums"
                :class="index % 2 === 1 && years.length > 6 ? 'max-sm:hidden' : undefined"
                :style="{ left: `${tick.left}%` }"
              >
                {{ tick.year }}
              </span>
            </div>
          </div>

          <ol class="m-0 flex list-none flex-col p-0">
            <li
              v-for="row in group.rows"
              :key="row.playerId"
              class="flex flex-col gap-1 px-2 py-2 sm:min-h-row sm:flex-row sm:items-center sm:gap-0 sm:py-1"
            >
              <div class="flex min-w-0 flex-col gap-0.5 sm:w-54 sm:shrink-0 sm:pe-4">
                <SLink
                  :to="profilePath(row, group.staff)"
                  class="truncate text-sm"
                  :class="row.current ? 'text-highlighted' : undefined"
                >
                  {{ row.name }}
                </SLink>
                <span class="text-xs text-muted tabular-nums">{{ rowLabel(row) }}</span>
              </div>
              <div class="relative h-4 flex-1" aria-hidden="true">
                <span
                  v-for="tick in years"
                  :key="tick.year"
                  class="absolute inset-y-0 w-px bg-elevated"
                  :style="{ left: `${tick.left}%` }"
                />
                <span
                  v-for="stint in row.stints"
                  :key="stint.contractId"
                  class="absolute top-1/2 h-2 -translate-y-1/2 rounded-full"
                  :class="barClass(stint, group.staff)"
                  :style="barStyle(stint)"
                />
              </div>
            </li>
          </ol>
        </div>

        <ul
          v-if="!group.staff && hasBench"
          class="m-0 mt-3 flex list-none flex-wrap gap-4 p-0 px-2 text-xs text-muted"
        >
          <li class="flex items-center gap-2">
            <span class="h-2 w-4 rounded-full bg-blue-solid" aria-hidden="true" />
            {{ t("common.contractRole.active") }}
          </li>
          <li class="flex items-center gap-2">
            <span class="h-2 w-4 rounded-full bg-blue-solid/40" aria-hidden="true" />
            {{ t("page.team.slug.rosterHistory.benchOrLoan") }}
          </li>
        </ul>
      </HubRail>
    </section>
  </div>
</template>
