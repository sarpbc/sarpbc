<script lang="ts" setup>
import {
  countryCode,
  countryPath,
  isStaffContractRole,
  playerPath,
  playerStatsPath,
  staffPath,
  teamPath,
} from "@sarpbc/utils";
import { fitSeoDescription, fitSeoTitle, matchResultParams } from "~/utils/seo-snippet";
import { buildPerson } from "~/utils/structuredData/entity";

const { t, locale } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs, setJsonLd } = useStructuredData();
const route = useRoute();
const localePath = useLocalePath();

const slug = computed(() => String(route.params.slug));

const { data: player, error: playerError } = await useAsyncData(
  () => `player-slug-${slug.value}`,
  () => getPlayerFromSlug(slug.value),
  { watch: [slug] },
);

if (!player.value) {
  throwEntityLoadError(playerError.value, {
    failed: t("page.player.slug.failedToLoadPlayerData"),
    notFound: t("page.player.slug.playerNotFound"),
  });
}

if (player.value && route.query.tab === "stats") {
  const { tab: _tab, ...query } = route.query;

  await navigateTo(
    { path: localePath(playerStatsPath(player.value.slug)), query },
    { redirectCode: 301, replace: true },
  );
} else if (player.value && player.value.slug !== slug.value) {
  await redirectToCanonical(route, localePath(playerPath(player.value.slug)));
}

const loadedPlayer = player.value;
const currentPlayer = computed(() => player.value ?? loadedPlayer);
const playerId = computed(() => player.value?.id ?? "");

const { data: oldTeams } = await useAsyncData(
  () => `player-old-teams-${playerId.value}`,
  () => getPlayerOldTeams(playerId.value),
  { default: () => [], watch: [playerId] },
);

const hasStaffCareer = computed(
  () =>
    isStaffContractRole(currentPlayer.value.role) ||
    (oldTeams.value ?? []).some((contract) => isStaffContractRole(contract.role)),
);

const {
  trophies,
  pending: trophiesPending,
  error: trophiesError,
  refresh: refreshTrophies,
} = useEntityTrophies("player", playerId);

const {
  awards,
  hasAwards,
  pending: awardsPending,
  error: awardsError,
  refresh: refreshAwards,
} = usePlayerAwards(playerId);

const showAwardsSection = computed(
  () => awardsPending.value || Boolean(awardsError.value) || hasAwards.value,
);

const {
  standIns,
  hasStandIns,
  pending: standInsPending,
  error: standInsError,
  refresh: refreshStandIns,
} = usePlayerStandIns(playerId);

const showStandInsSection = computed(
  () => standInsPending.value || Boolean(standInsError.value) || hasStandIns.value,
);

const {
  live: liveMatches,
  upcoming: upcomingMatches,
  past: pastMatches,
  pending: matchesPending,
  error: matchesError,
  refresh: refreshMatches,
} = useEntityMatches("player", playerId);

const {
  live: liveEvents,
  upcoming: upcomingEvents,
  past: pastEvents,
  pending: eventsPending,
  error: eventsError,
  refresh: refreshEvents,
} = useEntityTournaments("player", playerId);

const mediumDate = computed(() => mediumDateFormatter(locale.value));

const realName = computed(() =>
  [currentPlayer.value.firstName, currentPlayer.value.lastName]
    .flatMap((part) => part?.trim() || [])
    .join(" "),
);

const countryName = useCountryName();
const nationalityCode = computed(() => countryCode(currentPlayer.value.nationality));

const birthday = computed(() =>
  currentPlayer.value.birthday ? new Date(currentPlayer.value.birthday) : null,
);

const { tab, tabItems } = usePlayerTabs(() => player.value?.slug ?? slug.value);

const title = computed(() => {
  const { name, team } = currentPlayer.value;

  if (!name) {
    return t("page.player.slug.seoTitleDefault");
  }

  const hasAge = birthday.value !== null;

  return fitSeoTitle(
    ...(team?.name
      ? [
          t(hasAge ? "page.player.slug.seoTitleTeamAge" : "page.player.slug.seoTitleTeam", {
            name,
            team: team.name,
          }),
        ]
      : []),
    t(hasAge ? "page.player.slug.seoTitleAge" : "page.player.slug.seoTitleWithName", { name }),
  );
});

const description = computed(() => {
  const { name, team, role } = currentPlayer.value;

  if (!name) {
    return t("page.player.slug.seoDescriptionDefault");
  }

  const teamLabel =
    team?.name && role && role !== "active"
      ? `${team.name} (${t(`common.contractRole.${role}`)})`
      : team?.name;

  const [lastMatch] = pastMatches.value;
  const lastResult = lastMatch ? matchResultParams(lastMatch) : null;

  return fitSeoDescription(
    teamLabel
      ? t("page.player.slug.seoDescriptionTeam", { name, team: teamLabel })
      : t("page.player.slug.seoDescriptionNoTeam", { name }),
    birthday.value
      ? t("page.player.slug.seoAge", { years: getAgeFromBirthday(birthday.value) })
      : null,
    nationalityCode.value
      ? t("page.player.slug.seoNationality", { country: countryName(nationalityCode.value) })
      : null,
    lastResult ? t("page.player.slug.seoLastResult", lastResult) : null,
    t("page.player.slug.seoDescriptionTail"),
  );
});

setPageSeo({
  description,
  image: currentPlayer.value.imageUrl || undefined,
  title,
});

setJsonLd("ld-json-person", () => {
  const { imageUrl, name, slug: playerSlug, team } = currentPlayer.value;

  return buildPerson({
    imageUrl,
    name,
    nationality: nationalityCode.value ? countryName(nationalityCode.value) : undefined,
    path: localePath(playerPath(playerSlug)),
    realName: realName.value,
    team: team ? { name: team.name, path: localePath(teamPath(team.slug)) } : undefined,
  });
});

setBreadcrumbs(() => [
  { name: t("general.players"), unlocalizedPath: "/player" },
  { name: currentPlayer.value.name, unlocalizedPath: playerPath(currentPlayer.value.slug) },
]);
</script>

<template>
  <HubPageBody>
    <div class="w-full flex min-w-0 flex-col gap-8">
      <HubCrossCard class="@container w-full min-w-0">
        <div
          class="grid w-full min-w-0 grid-cols-[6rem_minmax(0,1fr)] gap-x-4 self-stretch px-2 @lg:grid-cols-[15rem_minmax(0,1fr)] @lg:grid-rows-[auto_1fr] @lg:gap-x-0 @lg:px-0"
        >
          <div
            class="flex aspect-square items-center justify-center self-start overflow-hidden bg-muted @lg:row-span-2"
          >
            <NuxtImg
              v-if="currentPlayer.imageUrl"
              :src="currentPlayer.imageUrl"
              :alt="currentPlayer.name"
              width="480"
              height="480"
              sizes="96px sm:240px"
              preload
              class="h-full w-full object-cover"
            />
            <PlayerImg v-else :player-name="currentPlayer.name" size="xl" />
          </div>
          <div class="flex min-w-0 flex-col gap-1 self-center @lg:self-start @lg:px-6 @lg:pt-6">
            <span class="text-xs text-muted">{{ t("page.player.slug.kicker") }}</span>
            <h1
              class="mt-1 text-3xl font-medium tracking-tight text-highlighted text-balance wrap-anywhere"
            >
              {{ currentPlayer.name }}
            </h1>
            <div
              v-if="currentPlayer.nationality || realName"
              class="flex min-w-0 flex-row items-center gap-2"
            >
              <SLink
                v-if="nationalityCode"
                :to="$localePath(countryPath(nationalityCode))"
                :aria-label="countryName(nationalityCode)"
                class="inline-flex"
              >
                <FlagIcon :nationality="nationalityCode" size="md" />
              </SLink>
              <FlagIcon v-else :nationality="currentPlayer.nationality" size="md" />
              <span v-if="realName" class="truncate text-sm text-muted">{{ realName }}</span>
            </div>
          </div>
          <dl
            class="col-span-2 flex min-w-0 flex-col pt-4 @lg:col-span-1 @lg:self-end @lg:px-6 @lg:pt-7 @lg:pb-2"
          >
            <div
              v-if="birthday"
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.player.slug.age") }}</dt>
              <dd class="min-w-0">
                <STooltip align="center" side="top" :text="mediumDate.format(birthday)">
                  <span class="text-sm font-medium tabular-nums">
                    {{ t("page.player.slug.xYears", { years: getAgeFromBirthday(birthday) }) }}
                  </span>
                </STooltip>
              </dd>
            </div>
            <div
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.player.slug.currentTeam") }}</dt>
              <dd class="min-w-0 flex justify-end">
                <SLink
                  v-if="currentPlayer.team"
                  :to="$localePath(teamPath(currentPlayer.team.slug))"
                  class="inline-flex items-center gap-2 min-w-0 text-sm font-medium"
                >
                  <TeamImg
                    :team-name="currentPlayer.team.name"
                    :logo="currentPlayer.team"
                    size="xs"
                  />
                  <span class="truncate">{{ currentPlayer.team.name }}</span>
                </SLink>
                <span v-else class="text-sm text-muted">
                  {{ t("page.player.slug.freeAgent") }}
                </span>
              </dd>
            </div>
            <div
              v-if="currentPlayer.role && currentPlayer.role !== 'active'"
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.player.slug.role") }}</dt>
              <dd class="min-w-0 text-sm font-medium">
                {{ t(`common.contractRole.${currentPlayer.role}`) }}
              </dd>
            </div>
            <div
              v-if="hasStaffCareer"
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.player.slug.staffCareer") }}</dt>
              <dd class="min-w-0">
                <SLink :to="$localePath(staffPath(currentPlayer.slug))" class="text-sm font-medium">
                  {{ t("page.player.slug.viewStaffProfile") }}
                </SLink>
              </dd>
            </div>
          </dl>
        </div>
      </HubCrossCard>

      <HubTabNav :items="tabItems" :ariaLabel="t('page.player.slug.tabsLabel')" />

      <template v-if="tab === 'info'">
        <PlayerFormerTeams v-if="oldTeams && oldTeams.length > 0" :contracts="oldTeams" />
        <NewsLatest kind="player" :slug="currentPlayer.slug" />
        <PlayerControlsSection :slug="currentPlayer.slug" />
        <PlayerFaqSection :player="currentPlayer" :trophies="trophies" />
      </template>

      <template v-else-if="tab === 'matches'">
        <EntityMatchesSection
          kind="player"
          :upcoming-matches="upcomingMatches"
          :past-matches="pastMatches"
          :live-matches="liveMatches"
          :pending="matchesPending"
          :has-error="Boolean(matchesError)"
          @retry="refreshMatches()"
        />

        <PlayerStandInsSection
          v-if="showStandInsSection"
          :stand-ins="standIns"
          :pending="standInsPending"
          :has-error="Boolean(standInsError)"
          @retry="refreshStandIns()"
        />
      </template>

      <EntityEventsSection
        kind="player"
        v-else-if="tab === 'events'"
        :upcoming-events="upcomingEvents"
        :past-events="pastEvents"
        :live-events="liveEvents"
        :pending="eventsPending"
        :has-error="Boolean(eventsError)"
        @retry="refreshEvents()"
      />

      <EarningsSection v-else-if="tab === 'earnings'" owner="player" :owner-id="playerId" />

      <template v-else>
        <EntityTrophyCabinet
          kind="player"
          :trophies="trophies"
          :pending="trophiesPending"
          :has-error="Boolean(trophiesError)"
          @retry="refreshTrophies()"
        />

        <PlayerAwardsSection
          v-if="showAwardsSection"
          :awards="awards"
          :pending="awardsPending"
          :has-error="Boolean(awardsError)"
          @retry="refreshAwards()"
        />
      </template>
    </div>
  </HubPageBody>
</template>
