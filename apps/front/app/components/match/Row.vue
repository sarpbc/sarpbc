<script lang="ts" setup>
import { participantLogo } from "@sarpbc/utils";
import type { MatchRowItem } from "~/types/matches";
import { getMatchParticipantScore } from "~/utils/match-score";
import { daysFromToday, parseMatchDate } from "~/utils/calendar-day";
import { shortTeamName } from "~/utils/short-team-name";

const { locale, t } = useI18n();

const hourDf = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      hour: "numeric",
      minute: "2-digit",
    }),
);

const dayDf = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      day: "numeric",
      month: "short",
    }),
);

const {
  match,
  live = false,
  stacked = false,
  showDate = true,
} = defineProps<{
  match: MatchRowItem;
  live?: boolean;
  stacked?: boolean;
  showDate?: boolean;
}>();

type ScheduleDisplay =
  | { kind: "time"; time: string }
  | { kind: "tomorrow"; label: string; time: string }
  | { kind: "date"; date: string };

const schedule = computed(() => {
  const beginAt = parseMatchDate(match.beginAt);

  if (!beginAt) {
    return null;
  }

  const time = hourDf.value.format(beginAt);

  if (!showDate) {
    return { kind: "time", time };
  }

  const offset = daysFromToday(beginAt);

  if (offset === 0) {
    return { kind: "time", time };
  }

  if (offset === 1) {
    return { kind: "tomorrow", label: t("components.match.tomorrowShort"), time };
  }

  return { date: dayDf.value.format(beginAt), kind: "date" };
});

const teamA = computed(() => match.participants?.[0]);
const teamB = computed(() => match.participants?.[1]);

const openSlotLabel = useOpenSlotLabel();

const sideName = (index: number) =>
  slotName(match.participants, index) ??
  openSlotLabel(pendingSlotCandidates(match.participants, match.pendingSides, index));

const teamAName = computed(() => sideName(0));
const teamBName = computed(() => sideName(1));

const { isConcealed } = useSpoilerFree();

const concealed = computed(() =>
  isConcealed({ matchId: match.id, tournamentId: match.tournament?.id }),
);

const scoreA = computed(() =>
  concealed.value ? null : getMatchParticipantScore(match.results, teamA.value?.id),
);

const scoreB = computed(() =>
  concealed.value ? null : getMatchParticipantScore(match.results, teamB.value?.id),
);

const scoreChanged = ref(false);
let flashTimer: ReturnType<typeof setTimeout> | undefined;

watch([scoreA, scoreB], () => {
  if (concealed.value) {
    return;
  }

  scoreChanged.value = true;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    scoreChanged.value = false;
  }, HIGHLIGHT_MS);
});

onBeforeUnmount(() => clearTimeout(flashTimer));

const sides = computed(() => [
  {
    key: "a",
    logo: teamA.value && participantLogo(teamA.value),
    name: teamAName.value,
    other: scoreB.value,
    score: scoreA.value,
    slot: 0,
  },
  {
    key: "b",
    logo: teamB.value && participantLogo(teamB.value),
    name: teamBName.value,
    other: scoreA.value,
    score: scoreB.value,
    slot: 1,
  },
]);

const liveScoreClass = (score: number | null, other: number | null) => {
  if (score === null || other === null || score === other) {
    return "text-highlighted";
  }

  return score > other ? "text-highlighted" : "text-muted";
};
</script>

<template>
  <HubListItem v-if="stacked" class="min-w-0">
    <div class="flex w-full min-w-0 items-center gap-3 text-sm">
      <div class="flex min-w-0 flex-1 flex-col gap-1" :class="{ 'score-flash': scoreChanged }">
        <div
          v-for="side in sides"
          :key="side.key"
          class="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-center gap-2"
        >
          <TeamImg
            :team-name="slotName(match.participants, side.slot)"
            :logo="side.logo"
            size="xs"
          />
          <span class="truncate text-default group-hover:text-highlighted" :title="side.name">
            {{ side.name }}
          </span>
        </div>
      </div>
      <span
        v-if="live"
        class="flex shrink-0 items-center gap-2"
        aria-live="polite"
        :aria-label="
          concealed
            ? `${$t('components.match.liveShort')} ${$t('components.spoiler.hidden')}`
            : `${$t('components.match.liveShort')} ${scoreA ?? '–'} – ${scoreB ?? '–'}`
        "
      >
        <MatchLiveDot />
        <SpoilerHidden v-if="concealed" aria-hidden="true" />
        <span v-else class="flex flex-col items-end gap-1 tabular-nums" aria-hidden="true">
          <span
            v-for="side in sides"
            :key="side.key"
            :class="liveScoreClass(side.score, side.other)"
          >
            {{ side.score ?? "–" }}
          </span>
        </span>
      </span>
      <span v-else class="flex w-12 shrink-0 flex-col items-end text-xs tabular-nums leading-tight">
        <template v-if="schedule?.kind === 'tomorrow'">
          <span class="text-muted">{{ schedule.label }}</span>
          <span class="text-default">{{ schedule.time }}</span>
        </template>
        <span v-else-if="schedule?.kind === 'time'" class="text-default">{{ schedule.time }}</span>
        <span v-else-if="schedule?.kind === 'date'" class="text-muted">{{ schedule.date }}</span>
        <span v-else class="text-muted" aria-hidden="true">–</span>
      </span>
    </div>
  </HubListItem>
  <HubListItem v-else>
    <div
      class="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)] items-center gap-x-1.5 text-xs"
    >
      <span class="truncate text-end text-default group-hover:text-highlighted" :title="teamAName">
        {{ shortTeamName(teamAName) }}
      </span>
      <TeamImg
        :team-name="slotName(match.participants, 0)"
        :logo="teamA && participantLogo(teamA)"
        size="xs"
      />
      <span
        class="flex min-w-12 flex-col items-center justify-center text-center tabular-nums leading-tight"
        :class="{ 'score-flash': scoreChanged }"
        aria-live="polite"
        :aria-label="
          live
            ? concealed
              ? `${$t('components.match.liveShort')} ${$t('components.spoiler.hidden')}`
              : `${$t('components.match.liveShort')} ${scoreA ?? '–'} – ${scoreB ?? '–'}`
            : undefined
        "
      >
        <template v-if="live">
          <span class="font-medium text-red-text" aria-hidden="true">
            {{ $t("components.match.liveShort") }}
          </span>
          <SpoilerHidden v-if="concealed" aria-hidden="true" />
          <span
            v-else-if="scoreA !== null || scoreB !== null"
            class="flex gap-1"
            aria-hidden="true"
          >
            <span :class="liveScoreClass(scoreA, scoreB)">{{ scoreA ?? "–" }}</span>
            <span class="text-muted">-</span>
            <span :class="liveScoreClass(scoreB, scoreA)">{{ scoreB ?? "–" }}</span>
          </span>
        </template>
        <template v-else-if="schedule?.kind === 'tomorrow'">
          <span class="text-muted">{{ schedule.label }}</span>
          <span class="text-default">{{ schedule.time }}</span>
        </template>
        <span v-else-if="schedule?.kind === 'time'" class="text-default">{{ schedule.time }}</span>
        <span v-else-if="schedule?.kind === 'date'" class="text-muted">{{ schedule.date }}</span>
        <span v-else class="text-muted" aria-hidden="true">–</span>
      </span>
      <TeamImg
        :team-name="slotName(match.participants, 1)"
        :logo="teamB && participantLogo(teamB)"
        size="xs"
      />
      <span class="truncate text-default group-hover:text-highlighted" :title="teamBName">
        {{ shortTeamName(teamBName) }}
      </span>
    </div>
  </HubListItem>
</template>

<style scoped>
.score-flash {
  animation: score-flash var(--duration-emphasis) ease-out;
}

@keyframes score-flash {
  0%,
  15% {
    background-color: color-mix(in srgb, var(--ui-color-primary-500) 18%, transparent);
  }

  100% {
    background-color: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .score-flash {
    animation: none;
    background-color: color-mix(in srgb, var(--ui-color-primary-500) 12%, transparent);
  }
}
</style>
