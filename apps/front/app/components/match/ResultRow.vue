<script lang="ts" setup>
import { participantLogo } from "@sarpbc/utils";
import type { MatchRowItem } from "~/types/matches";
import { parseMatchDate } from "~/utils/calendar-day";
import { getMatchParticipantScore } from "~/utils/match-score";
import { shortTeamName } from "~/utils/short-team-name";

const {
  match,
  stacked = false,
  showDate = true,
} = defineProps<{
  match: MatchRowItem;
  stacked?: boolean;
  showDate?: boolean;
}>();

const teamA = computed(() => match.participants?.[0]);
const teamB = computed(() => match.participants?.[1]);
const nameA = computed(() => slotName(match.participants, 0) ?? "");
const nameB = computed(() => slotName(match.participants, 1) ?? "");

const { isConcealed } = useSpoilerFree();

const concealed = computed(() =>
  isConcealed({ matchId: match.id, tournamentId: match.tournament?.id }),
);

const winnerParticipantId = computed(() => {
  if (concealed.value || !match.results) {
    return null;
  }

  const [first, second] = match.results;

  if (!first || !second) {
    return null;
  }

  if (first.score > second.score) {
    return first.participant;
  }

  if (second.score > first.score) {
    return second.participant;
  }

  return null;
});

const participantClass = (participantId: string | undefined) => {
  if (participantId && winnerParticipantId.value === participantId) {
    return "font-medium text-highlighted";
  }

  return winnerParticipantId.value ? "text-muted" : "text-toned";
};

const { locale } = useI18n();

const date = computed(() => {
  const beginAt = parseMatchDate(match.beginAt);

  return beginAt
    ? new Intl.DateTimeFormat(locale.value, { day: "numeric", month: "short" }).format(beginAt)
    : null;
});

const sides = computed(() =>
  [
    { name: nameA.value, participant: teamA.value },
    { name: nameB.value, participant: teamB.value },
  ].flatMap(({ name, participant }) => (participant ? [{ name, participant }] : [])),
);
</script>

<template>
  <HubListItem v-if="stacked" class="min-w-0">
    <div v-if="sides.length === 2" class="flex w-full min-w-0 flex-col gap-1 text-sm leading-4">
      <div
        v-for="side in sides"
        :key="side.participant.id"
        class="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-2"
      >
        <TeamImg :team-name="side.name" :logo="participantLogo(side.participant)" size="xs" />
        <span class="truncate" :class="participantClass(side.participant.id)" :title="side.name">
          {{ shortTeamName(side.name) || $t("components.match.tbd") }}
        </span>
        <SpoilerHidden v-if="concealed" />
        <span v-else class="tabular-nums" :class="participantClass(side.participant.id)">
          <MatchForfeitMark v-if="match.forfeitedBy === side.participant.id" />
          <template v-else>
            {{ getMatchParticipantScore(match.results, side.participant.id) ?? "–" }}
          </template>
        </span>
      </div>
    </div>
  </HubListItem>
  <HubListItem v-else class="min-w-0">
    <div
      v-if="teamA && teamB"
      class="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(3rem,auto)_auto_minmax(0,1fr)] items-center gap-x-2 text-sm"
      :class="{
        'sm:grid-cols-[minmax(0,10rem)_auto_minmax(3rem,auto)_auto_minmax(0,10rem)_minmax(0,1fr)]':
          showDate,
      }"
    >
      <span class="truncate text-end" :class="participantClass(teamA.id)" :title="nameA">
        {{ shortTeamName(nameA) || $t("components.match.tbd") }}
      </span>
      <TeamImg :team-name="nameA" :logo="participantLogo(teamA)" size="xs" />
      <SpoilerHidden v-if="concealed" />
      <span v-else class="flex items-center justify-center gap-1 tabular-nums">
        <span :class="participantClass(teamA.id)">
          <MatchForfeitMark v-if="match.forfeitedBy === teamA.id" />
          <template v-else>{{ getMatchParticipantScore(match.results, teamA.id) ?? "–" }}</template>
        </span>
        <span class="text-muted" aria-hidden="true">-</span>
        <span :class="participantClass(teamB.id)">
          <MatchForfeitMark v-if="match.forfeitedBy === teamB.id" />
          <template v-else>{{ getMatchParticipantScore(match.results, teamB.id) ?? "–" }}</template>
        </span>
      </span>
      <TeamImg :team-name="nameB" :logo="participantLogo(teamB)" size="xs" />
      <span class="truncate" :class="participantClass(teamB.id)" :title="nameB">
        {{ shortTeamName(nameB) || $t("components.match.tbd") }}
      </span>
      <time
        v-if="showDate && date"
        :datetime="parseMatchDate(match.beginAt)?.toISOString()"
        class="hidden text-end text-xs text-muted tabular-nums sm:block"
      >
        {{ date }}
      </time>
    </div>
  </HubListItem>
</template>
