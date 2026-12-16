<script lang="ts" setup>
import type { RankingEntry, RankingPlace } from "@sarpbc/types";
import { teamPath, tournamentEventPath } from "@sarpbc/utils";

const { entry } = defineProps<{ entry: RankingEntry }>();

const { t, n } = useI18n();
const localePath = useLocalePath();

const open = ref(false);
const resultsId = useId();

const placeLabel = (place: RankingPlace) => {
  switch (place) {
    case 1: {
      return t("page.ranking.places.winner");
    }

    case 2: {
      return t("page.ranking.places.runnerUp");
    }

    case 4:
    case 8:
    case 16: {
      return t("page.ranking.places.top", { place });
    }

    default: {
      const exhaustive: never = place;

      return exhaustive;
    }
  }
};
</script>

<template>
  <li>
    <HubListItem class="gap-3">
      <span class="w-5 shrink-0 text-right text-xs text-muted tabular-nums">{{ entry.rank }}</span>
      <TeamImg :team-name="entry.team.name" :logo="entry.team" size="xs" />
      <SLink
        :to="localePath(teamPath(entry.team.slug))"
        class="min-w-0 shrink-0 truncate text-row max-sm:flex-1"
        translate="no"
      >
        {{ entry.team.name }}
      </SLink>
      <span class="hidden min-w-0 flex-1 truncate text-xs text-muted sm:inline" translate="no">
        {{ entry.players.map(({ name }) => name).join(", ") }}
      </span>
      <span class="shrink-0 text-sm text-default tabular-nums">
        {{ t("page.ranking.points", { points: n(entry.points) }) }}
      </span>
      <SButton
        variant="tertiary"
        size="sm"
        :icon="open ? 'i-fluent-chevron-up-24-regular' : 'i-fluent-chevron-down-24-regular'"
        :aria-label="t('page.ranking.showResults', { team: entry.team.name })"
        :aria-expanded="open"
        :aria-controls="resultsId"
        @click="open = !open"
      />
    </HubListItem>
    <ul v-show="open" :id="resultsId" class="bg-elevated">
      <li v-for="result in entry.results" :key="`${result.event.slug}-${result.teamName}`">
        <HubListItem size="compact" class="gap-3 text-xs">
          <div class="flex min-w-0 flex-1 flex-col sm:flex-row sm:justify-between sm:gap-3">
            <SLink
              :to="localePath(tournamentEventPath(result.event.slug))"
              class="min-w-0 truncate"
              translate="no"
            >
              {{ result.event.name }}
            </SLink>
            <span v-if="result.teamName !== entry.team.name" class="truncate text-muted">
              {{ t("page.ranking.earnedWith", { team: result.teamName }) }}
            </span>
          </div>
          <span class="shrink-0 text-muted">{{ placeLabel(result.place) }}</span>
          <span class="shrink-0 text-default tabular-nums">
            {{ t("page.ranking.points", { points: n(result.points) }) }}
          </span>
        </HubListItem>
      </li>
    </ul>
  </li>
</template>
