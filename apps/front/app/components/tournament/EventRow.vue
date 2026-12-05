<script lang="ts" setup>
import type { TournamentEventSummary } from "@sarpbc/types";
import { tournamentEventPath } from "@sarpbc/utils";
import { formatTournamentShortDateRange } from "~/utils/tournament-status";

const { event } = defineProps<{ event: TournamentEventSummary }>();

const { locale } = useI18n();

const dateLabel = computed(() =>
  formatTournamentShortDateRange(event.beginAt, event.endAt, locale.value, { withYear: true }),
);
</script>

<template>
  <SLink
    :to="$localePath(tournamentEventPath(event.slug))"
    class="interactive-surface flex min-h-9 min-w-0 items-center rounded-control px-2 py-1.5 text-sm"
  >
    <span class="flex min-w-0 flex-col">
      <span class="truncate font-medium text-highlighted">{{ event.name }}</span>
      <span v-if="dateLabel" class="truncate text-xs text-muted tabular-nums">
        {{ dateLabel }}
      </span>
    </span>
  </SLink>
</template>
