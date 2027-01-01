<script lang="ts" setup>
import type { TournamentTab } from "@sarpbc/types";
import {
  distinctStageName,
  tournamentEventPath,
  tournamentStageLabel,
  tournamentStagePath,
} from "@sarpbc/utils";
import { tournamentCalendarPath } from "~/utils/calendar/ics";
import { leagueSeo } from "~/utils/league-seo";
import { fitSeoTitle } from "~/utils/seo-snippet";
import {
  buildTournamentSportsEvent,
  getTournamentChampion,
} from "~/utils/structuredData/tournament-sports-event";
import { getTournamentTabFromRouteName, tournamentTabPath } from "~/utils/tournament-tab-route";

definePageMeta({ viewTransition: false });

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const getRouteBaseName = useRouteBaseName();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs, setJsonLd } = useStructuredData();

// WARNING: keep a string, not the segments array: switching Overview and Matches must not refetch the stage.
const stagePath = computed(() => `${String(route.params.event)}/${String(route.params.stage)}`);

const {
  data: resolved,
  pending,
  error,
  refresh,
} = await useAsyncData(
  () => tournamentPathData.key(stagePath.value.split("/")),
  async () => await tournamentPathData.load(stagePath.value.split("/")),
  {
    default: () => null,
    watch: [stagePath],
  },
);

if (resolved.value?.kind !== "stage") {
  throwEntityLoadError(error.value, {
    failed: t("page.tournaments.id.error"),
    notFound: t("page.tournaments.id.notFound"),
  });
}

const activeTab = computed<TournamentTab>(() =>
  getTournamentTabFromRouteName(getRouteBaseName(route)),
);

const { tournament: resolvedStage, tab: resolvedTab } = resolved.value;
const requestedTab = resolvedTab === "overview" ? activeTab.value : resolvedTab;

const canonicalPath = localePath(
  tournamentTabPath(
    requestedTab === "stats" && resolvedStage.source === "startgg" ? "overview" : requestedTab,
    resolvedStage.event.slug,
    resolvedStage.slug,
  ),
);

if (route.path !== canonicalPath) {
  await redirectToCanonical(route, canonicalPath);
}

const tournament = computed(() =>
  resolved.value?.kind === "stage" ? resolved.value.tournament : null,
);

const teamCount = computed(() => tournament.value?.participants?.length ?? 0);

const tabSeoKeys: Record<TournamentTab, { titles: string[]; description: string }> = {
  matches: {
    description: "page.tournaments.id.seoDescriptionMatches",
    titles: ["page.tournaments.id.seoTitleMatches"],
  },
  overview: {
    description: "page.tournaments.id.seoDescription",
    titles: [
      "page.tournaments.id.seoTitle",
      "page.tournaments.id.seoTitleShort",
      "page.tournaments.id.seoTitleBracket",
    ],
  },
  stats: {
    description: "page.tournaments.id.seoDescriptionStats",
    titles: ["page.tournaments.id.seoTitleStats"],
  },
};

const overviewLeagueSeo = computed(() => {
  const stage = tournament.value;

  if (!stage || activeTab.value !== "overview") {
    return null;
  }

  const league = leagueSeo(stage.league, stage.beginAt);

  return league ? { ...league, stageName: distinctStageName(stage) ?? stage.name.trim() } : null;
});

const title = computed(() => {
  if (overviewLeagueSeo.value) {
    const { key, stageName, year } = overviewLeagueSeo.value;

    return t(`${key}.stageTitle`, { stageName, year });
  }

  if (!tournament.value) {
    return t("page.tournaments.id.seoTitleDefault");
  }

  const tournamentName = tournamentStageLabel(tournament.value);

  return fitSeoTitle(
    ...tabSeoKeys[activeTab.value].titles.map((key) => t(key, { tournamentName })),
  );
});

const description = computed(() => {
  if (overviewLeagueSeo.value) {
    const { key, stageName, year } = overviewLeagueSeo.value;

    return t(`${key}.stageDescription`, { stageName, year });
  }

  return tournament.value
    ? t(tabSeoKeys[activeTab.value].description, {
        tournamentName: tournamentStageLabel(tournament.value),
      })
    : t("page.tournaments.id.seoDescriptionDefault");
});

setPageSeo({
  description,
  indexable: () => activeTab.value === "overview" && (tournament.value?.matches.length ?? 0) > 0,
  title,
});

const { isConcealed } = useSpoilerFree();

const tournamentJsonLd = computed(() => {
  if (!tournament.value) {
    return null;
  }

  const concealed = isConcealed({ tournamentId: tournament.value.id });

  return buildTournamentSportsEvent(
    concealed ? { ...tournament.value, winner: null } : tournament.value,
  );
});

setJsonLd("ld-json-tournament-detail", tournamentJsonLd);

setBreadcrumbs(() => {
  const stage = tournament.value;

  return stage
    ? [
        { name: t("general.tournaments"), unlocalizedPath: "/tournaments" },
        { name: stage.event.name, unlocalizedPath: tournamentEventPath(stage.event.slug) },
        {
          name: distinctStageName(stage) ?? stage.name.trim(),
          unlocalizedPath: tournamentStagePath(stage.event.slug, stage.slug),
        },
      ]
    : null;
});
</script>

<template>
  <HubPageBody>
    <HubCard v-if="pending" class="min-h-row-stack">
      <div class="w-full p-4 animate-pulse flex flex-col gap-3 items-center">
        <div class="h-3 w-32 rounded-control bg-elevated" />
        <div class="h-8 w-full max-w-md rounded-control bg-elevated" />
        <div class="h-3 w-48 rounded-control bg-elevated" />
      </div>
    </HubCard>

    <HubCard v-else-if="error" class="flex min-h-row-stack h-row-grid items-center">
      <SErrorState :message="t('page.tournaments.id.error')" @retry="refresh()" />
    </HubCard>

    <template v-else-if="tournament">
      <TournamentHero
        :title="tournament.name"
        :logo-url="tournament.imageUrl?.trim() || tournament.league?.imageUrl"
        :begin-at="tournament.beginAt"
        :end-at="tournament.endAt"
        :prizepool="tournament.prizepool"
        :type="tournament.type"
        :count-label="
          teamCount > 0 ? t(participantsCountKey(tournament.format), { count: teamCount }) : null
        "
        :champion="getTournamentChampion(tournament)"
        :format="tournament.format"
        :calendar-path="tournamentCalendarPath(tournament.id)"
        :spoiler-tournament-ids="[tournament.id]"
      >
        <template #kicker>
          <SLink
            :to="localePath(tournamentEventPath(tournament.event.slug))"
            class="text-sm text-pretty"
          >
            {{ tournament.event.name }}
          </SLink>
        </template>
        <TournamentHeader
          :event-slug="tournament.event.slug"
          :stage-slug="tournament.slug"
          :active-tab="activeTab"
          :stats="tournament.source !== 'startgg'"
        />
      </TournamentHero>
      <NuxtPage :tournament="tournament" />
    </template>
  </HubPageBody>
</template>
