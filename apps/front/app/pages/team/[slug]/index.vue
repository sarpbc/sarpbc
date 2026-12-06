<script lang="ts" setup>
import { playerPath, selectActiveRosterPlayers, selectTeamStaff, teamPath } from "@sarpbc/utils";
import { buildSportsTeam } from "~/utils/structuredData/entity";

const route = useRoute();
const localePath = useLocalePath();
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs, setJsonLd } = useStructuredData();

const { slug, team, teamId, pending, error, refresh } = await useTeamByRouteSlug();

if (!team.value) {
  throwEntityLoadError(error.value, {
    failed: t("page.team.slug.failedToLoadTeamData"),
    notFound: t("page.team.slug.teamNotFound"),
  });
}

if (team.value && team.value.slug !== slug.value) {
  await redirectToCanonical(route, localePath(teamPath(team.value.slug)));
}

const {
  trophies,
  pending: trophiesPending,
  error: trophiesError,
  refresh: refreshTrophies,
} = useEntityTrophies("team", teamId);

const {
  live: liveEvents,
  upcoming: upcomingEvents,
  past: pastEvents,
  pending: eventsPending,
  error: eventsError,
  refresh: refreshEvents,
} = useEntityTournaments("team", teamId);

const {
  live: liveMatches,
  upcoming: upcomingMatches,
  past: pastMatches,
  pending: matchesPending,
  error: matchesError,
  refresh: refreshMatches,
} = useEntityMatches("team", teamId);

const {
  eras: rosterHistoryEras,
  pending: rosterHistoryPending,
  error: rosterHistoryError,
  refresh: refreshRosterHistory,
} = useTeamRosterHistory(teamId);

const activeRoster = computed(() => selectActiveRosterPlayers(team.value?.players ?? []));
const staff = computed(() => selectTeamStaff(team.value?.players ?? []));

const teamNationalities = computed(() => {
  if (!activeRoster.value.length) {
    return [];
  }

  return activeRoster.value
    .map((player) => player.nationality)
    .filter((nationality): nationality is string => Boolean(nationality?.trim()));
});

const showRosterHistory = computed(
  () =>
    rosterHistoryPending.value ||
    Boolean(rosterHistoryError.value) ||
    rosterHistoryEras.value.length > 0,
);

const { tab, tabItems, setTab } = useEntityTabs("team");

const title = computed(() =>
  team.value?.name
    ? t("page.team.slug.seoTitleWithName", { name: team.value.name })
    : t("page.team.slug.seoTitleDefault"),
);

const description = computed(() => {
  const name = team.value?.name;

  if (!name) {
    return t("page.team.slug.seoDescriptionDefault");
  }

  const players = activeRoster.value.map((player) => player.name).join(", ");

  return players
    ? t("page.team.slug.seoDescriptionWithRoster", { name, players })
    : t("page.team.slug.seoDescriptionWithName", { name });
});

setPageSeo({
  description,
  image: team.value?.logoLightUrl || team.value?.imageUrl || undefined,
  title,
});

setJsonLd("ld-json-sports-team", () =>
  team.value
    ? buildSportsTeam({
        logoUrl: team.value.logoLightUrl || team.value.imageUrl,
        name: team.value.name,
        path: localePath(teamPath(team.value.slug)),
        players: activeRoster.value.map((player) => ({
          name: player.name,
          path: localePath(playerPath(player.slug)),
        })),
      })
    : null,
);

setBreadcrumbs(() =>
  team.value
    ? [
        { name: t("general.teams"), unlocalizedPath: "/team" },
        { name: team.value.name, unlocalizedPath: teamPath(team.value.slug) },
      ]
    : null,
);
</script>

<template>
  <HubPageBody>
    <div v-if="pending" class="w-full flex min-w-0 flex-col" aria-live="polite">
      <span class="sr-only">{{ t("page.team.slug.loadingTeam") }}</span>
      <HubCard class="flex w-full min-w-0 flex-col">
        <div class="flex min-h-row-stack w-full items-center gap-4 p-4 animate-pulse">
          <div class="size-16 shrink-0 bg-elevated" />
          <div class="flex flex-col gap-2">
            <div class="h-6 w-48 bg-elevated" />
            <div class="h-4 w-24 bg-elevated" />
          </div>
        </div>
        <div class="h-row border-t border-separator" />
      </HubCard>
    </div>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.team.slug.failedToLoadTeamData')" @retry="refresh()" />
    </HubCard>

    <div v-else-if="team" class="w-full flex min-w-0 flex-col gap-8">
      <HubCrossCard class="w-full min-w-0">
        <div class="flex w-full min-w-0 flex-row items-center gap-6 px-6 py-8">
          <TeamImg class="shrink-0" :team-name="team.name" :logo="team" size="lg" priority />
          <div class="flex min-w-0 flex-col items-start gap-1">
            <span class="text-xs text-muted">{{ t("page.team.slug.kicker") }}</span>
            <h1
              class="text-3xl font-medium tracking-tight text-highlighted text-balance wrap-anywhere"
            >
              {{ team.name }}
            </h1>
            <FlagNationalities
              v-if="teamNationalities.length > 0"
              :nationalities="teamNationalities"
              size="md"
              :fallback-to-continent="true"
            />
          </div>
        </div>
      </HubCrossCard>

      <TeamRosterSection :players="activeRoster" />

      <div class="flex h-row items-center justify-center px-2">
        <STabs
          :model-value="tab"
          :items="tabItems"
          :ariaLabel="t('page.team.slug.tabsLabel')"
          @update:model-value="setTab"
        />
      </div>

      <template v-if="tab === 'info'">
        <TeamStaffSection v-if="staff.length > 0" :staff="staff" />
        <TeamNameHistory v-if="team.aliases.length > 0" :aliases="team.aliases" />
        <TeamRosterTimeline
          v-if="showRosterHistory"
          :eras="rosterHistoryEras"
          :pending="rosterHistoryPending"
          :has-error="Boolean(rosterHistoryError)"
          @retry="refreshRosterHistory()"
        />
        <TransferLatest :team="team.slug" />
        <TeamFaqSection
          :team="team"
          :players="activeRoster"
          :upcoming-matches="upcomingMatches"
          :live-matches="liveMatches"
        />
      </template>

      <EntityMatchesSection
        kind="team"
        v-else-if="tab === 'matches'"
        :upcoming-matches="upcomingMatches"
        :past-matches="pastMatches"
        :live-matches="liveMatches"
        :pending="matchesPending"
        :has-error="Boolean(matchesError)"
        @retry="refreshMatches()"
      />

      <EntityEventsSection
        kind="team"
        v-else-if="tab === 'events'"
        :upcoming-events="upcomingEvents"
        :past-events="pastEvents"
        :live-events="liveEvents"
        :pending="eventsPending"
        :has-error="Boolean(eventsError)"
        @retry="refreshEvents()"
      />

      <EarningsSection v-else-if="tab === 'earnings'" owner="team" :owner-id="team.id" />

      <EntityTrophyCabinet
        kind="team"
        v-else
        :trophies="trophies"
        :pending="trophiesPending"
        :has-error="Boolean(trophiesError)"
        @retry="refreshTrophies()"
      />
    </div>
  </HubPageBody>
</template>
