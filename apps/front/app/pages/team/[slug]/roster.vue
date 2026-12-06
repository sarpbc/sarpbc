<script lang="ts" setup>
import { teamPath, teamRosterPath } from "@sarpbc/utils";

const route = useRoute();
const localePath = useLocalePath();
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs } = useStructuredData();

const { slug, team, teamId, pending, error, refresh } = await useTeamByRouteSlug();

if (!team.value) {
  throwEntityLoadError(error.value, {
    failed: t("page.team.slug.failedToLoadTeamData"),
    notFound: t("page.team.slug.teamNotFound"),
  });
}

if (team.value && team.value.slug !== slug.value) {
  await redirectToCanonical(route, localePath(teamRosterPath(team.value.slug)));
}

const {
  timeline,
  pending: timelinePending,
  error: timelineError,
  refresh: refreshTimeline,
} = useTeamRosterHistory(teamId);

const playerCount = computed(() => timeline.value?.players.length ?? 0);

const since = computed(() =>
  timeline.value ? new Date(timeline.value.startMs).getUTCFullYear() : null,
);

setPageSeo({
  description: () =>
    team.value && since.value !== null
      ? t("page.team.roster.seoDescription", {
          count: playerCount.value,
          name: team.value.name,
          year: since.value,
        })
      : t("page.team.slug.seoDescriptionDefault"),
  image: team.value?.logoLightUrl || team.value?.imageUrl || undefined,
  indexable: () => timeline.value !== null,
  title: () =>
    team.value
      ? t("page.team.roster.seoTitle", { name: team.value.name })
      : t("page.team.slug.seoTitleDefault"),
});

setBreadcrumbs(() =>
  team.value
    ? [
        { name: t("general.teams"), unlocalizedPath: "/team" },
        { name: team.value.name, unlocalizedPath: teamPath(team.value.slug) },
        { name: t("page.team.slug.tabs.roster"), unlocalizedPath: teamRosterPath(team.value.slug) },
      ]
    : null,
);
</script>

<template>
  <HubPageBody>
    <div v-if="pending" class="w-full flex min-w-0 flex-col" aria-live="polite">
      <span class="sr-only">{{ t("page.team.slug.loadingTeam") }}</span>
      <HubCard class="flex min-h-row-stack w-full items-center gap-4 p-4">
        <SSkeleton class="size-16 shrink-0" />
        <div class="flex flex-col gap-2">
          <SSkeleton class="h-6 w-48" />
          <SSkeleton class="h-4 w-24" />
        </div>
      </HubCard>
    </div>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.team.slug.failedToLoadTeamData')" @retry="refresh()" />
    </HubCard>

    <div v-else-if="team" class="w-full flex min-w-0 flex-col gap-8">
      <TeamProfileHeader :team="team" on-roster />

      <TeamRosterTimeline
        :timeline="timeline"
        :pending="timelinePending"
        :has-error="Boolean(timelineError)"
        @retry="refreshTimeline()"
      />
    </div>
  </HubPageBody>
</template>
