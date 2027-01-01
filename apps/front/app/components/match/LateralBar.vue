<script lang="ts" setup>
import { teamPath } from "@sarpbc/utils";
import { filterMatchesTodayOrTomorrow } from "~/utils/calendar-day";
import { resolveMatchRailTitleKind } from "~/utils/match-rail-title";

const SOURCE = "lateral_bar" as const;
const MAX_RANKED_TEAMS = 5;
const MAX_LIVE_MATCHES = 5;
const MAX_RESULTS = 8;

const { t, n } = useI18n();
const { data } = await useUpcomingMatches();
const { data: topTeams } = await useRanking({ lazy: true, limit: MAX_RANKED_TEAMS });

const { data: results } = await useLazyAsyncData(
  `matches-results`,
  () => getSidebarMatchesResults(),
  { getCachedData: getSharedCachedData },
);

const liveMatches = computed(() => data.value?.live ?? []);
const visibleLiveMatches = computed(() => liveMatches.value.slice(0, MAX_LIVE_MATCHES));
const upcomingMatches = computed(() => filterMatchesTodayOrTomorrow(data.value?.upcoming ?? []));

const hasSchedule = computed(
  () => liveMatches.value.length > 0 || upcomingMatches.value.length > 0,
);

const resultMatches = computed(() => (results.value?.results ?? []).slice(0, MAX_RESULTS));
const hasResults = computed(() => resultMatches.value.length > 0);

const upcomingTitle = computed(() => {
  const kind = resolveMatchRailTitleKind(liveMatches.value, upcomingMatches.value);

  switch (kind) {
    case "today": {
      return t("components.match.todaysMatch");
    }

    case "tomorrow": {
      return t("components.match.tomorrowsMatch");
    }

    case "upcoming": {
      return t("components.match.upcomingMatches");
    }

    default: {
      const _exhaustive: never = kind;

      return _exhaustive;
    }
  }
});
</script>

<template>
  <div class="w-full flex flex-col">
    <HubRail v-if="hasSchedule" caption="lead" :title="upcomingTitle" :to="$localePath('/matches')">
      <HubCard>
        <div class="w-full flex flex-col">
          <MatchDiscoveryLink
            v-for="match in visibleLiveMatches"
            :key="match.id"
            :match="match"
            :source="SOURCE"
            status="live"
          >
            <MatchRow :match="match" :live="true" stacked />
          </MatchDiscoveryLink>
          <MatchDiscoveryLink
            v-for="match in upcomingMatches"
            :key="match.id"
            :match="match"
            :source="SOURCE"
            status="upcoming"
          >
            <MatchRow :match="match" stacked />
          </MatchDiscoveryLink>
        </div>
      </HubCard>
    </HubRail>
    <HubRail
      v-if="hasResults"
      :caption="hasSchedule ? 'section' : 'lead'"
      :title="$t('components.match.results')"
      :to="$localePath('/results')"
    >
      <HubCard>
        <div class="w-full flex flex-col">
          <MatchDiscoveryLink
            v-for="match in resultMatches"
            :key="match.id"
            :match="match"
            :source="SOURCE"
            status="finished"
          >
            <MatchResultRow :match="match" stacked />
          </MatchDiscoveryLink>
        </div>
      </HubCard>
    </HubRail>
    <HubRail
      v-if="topTeams.length > 0"
      :caption="hasSchedule || hasResults ? 'section' : 'lead'"
      :title="$t('page.ranking.title')"
      :to="$localePath('/ranking')"
    >
      <HubCard>
        <ol>
          <li v-for="entry in topTeams" :key="entry.team.slug">
            <HubListItem
              size="compact"
              :to="$localePath(teamPath(entry.team.slug))"
              class="gap-2 text-sm"
            >
              <span class="w-4 shrink-0 text-center text-xs text-muted tabular-nums">
                {{ entry.rank }}
              </span>
              <TeamImg :team-name="entry.team.name" :logo="entry.team" size="xs" />
              <span class="min-w-0 flex-1 truncate" translate="no">{{ entry.team.name }}</span>
              <span class="shrink-0 text-muted tabular-nums">
                {{ t("page.ranking.points", { points: n(entry.points) }) }}
              </span>
            </HubListItem>
          </li>
        </ol>
      </HubCard>
    </HubRail>
  </div>
</template>
