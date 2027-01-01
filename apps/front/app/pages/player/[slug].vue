<script lang="ts" setup>
import {
  countryCode,
  isStaffContractRole,
  playerPath,
  playerStatsPath,
  staffPath,
  teamPath,
} from "@sarpbc/utils";
import { fitSeoDescription, fitSeoTitle, matchResultParams } from "~/utils/seo-snippet";
import { buildPerson } from "~/utils/structuredData/entity";

const { t } = useI18n();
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

const {
  data: contracts,
  error: contractsError,
  refresh: refreshContracts,
} = await useAsyncData(
  () => `player-contracts-${playerId.value}`,
  () => getPlayerContracts(playerId.value),
  { default: () => [], watch: [playerId] },
);

const playerContracts = computed(() =>
  contracts.value.filter((contract) => !isStaffContractRole(contract.role)),
);

const retired = computed(() => isStaffContractRole(currentPlayer.value.role));

const staffRole = computed(() => {
  const { role } = currentPlayer.value;

  return isStaffContractRole(role)
    ? role
    : contracts.value.map((contract) => contract.role).find(isStaffContractRole);
});

const staffCareer = computed(() =>
  staffRole.value
    ? {
        label: t("page.player.slug.viewStaffProfile", {
          role: t(`common.contractRoleInline.${staffRole.value}`),
        }),
        to: localePath(staffPath(currentPlayer.value.slug)),
      }
    : null,
);

const {
  trophies,
  tournaments: wonTournaments,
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
      <PlayerProfileHeader
        :player="currentPlayer"
        :real-name="realName"
        :team="retired ? null : currentPlayer.team"
        :no-team-label="t(retired ? 'page.player.slug.retired' : 'page.player.slug.freeAgent')"
        :role="retired ? null : currentPlayer.role"
        :birthday="birthday"
        :career="staffCareer"
      />

      <HubTabNav :items="tabItems" :ariaLabel="t('page.player.slug.tabsLabel')" />

      <template v-if="tab === 'info'">
        <NewsLatest kind="player" :slug="currentPlayer.slug" />
        <PlayerControlsSection :slug="currentPlayer.slug" />
        <PlayerFaqSection :player="currentPlayer" :trophies="trophies" />
      </template>

      <PlayerTeams
        v-else-if="tab === 'teams'"
        :contracts="playerContracts"
        :wins="wonTournaments"
        :has-error="Boolean(contractsError)"
        @retry="refreshContracts()"
      />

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
