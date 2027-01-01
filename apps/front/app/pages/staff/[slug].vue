<script lang="ts" setup>
import { countryCode, isStaffContractRole, playerPath, staffPath, teamPath } from "@sarpbc/utils";
import { buildPerson } from "~/utils/structuredData/entity";

const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs, setJsonLd } = useStructuredData();
const countryName = useCountryName();
const route = useRoute();
const localePath = useLocalePath();

const slug = computed(() => String(route.params.slug));

const { data: staff, error: staffError } = await useAsyncData(
  () => `staff-slug-${slug.value}`,
  async (nuxtApp) => {
    const player = await getPlayerFromSlug(slug.value);

    if (!player) {
      return null;
    }

    // WARNING: the Nuxt context is lost after the first await, and apiFetch needs it to read the runtime config.
    const contracts = await nuxtApp.runWithContext(() => getPlayerContracts(player.id));

    return { contracts, player };
  },
  { watch: [slug] },
);

const staffContracts = computed(() =>
  (staff.value?.contracts ?? [])
    .filter((contract) => isStaffContractRole(contract.role))
    .toSorted((a, b) => b.startDate.localeCompare(a.startDate)),
);

if (!staff.value || staffContracts.value.length === 0) {
  throwEntityLoadError(staffError.value, {
    failed: t("page.staff.slug.failedToLoadStaffData"),
    notFound: t("page.staff.slug.staffNotFound"),
  });
}

if (staff.value && staff.value.player.slug !== slug.value) {
  await redirectToCanonical(route, localePath(staffPath(staff.value.player.slug)));
}

const loadedPerson = staff.value.player;
const person = computed(() => staff.value?.player ?? loadedPerson);
const staffId = computed(() => person.value.id);

const currentContract = computed(() => staffContracts.value.find((contract) => !contract.endDate));

const playerContracts = computed(() =>
  (staff.value?.contracts ?? []).filter((contract) => !isStaffContractRole(contract.role)),
);

const playerCareer = computed(() =>
  playerContracts.value.length > 0
    ? {
        label: t("page.staff.slug.viewPlayerProfile"),
        to: localePath(playerPath(person.value.slug)),
      }
    : null,
);

const birthday = computed(() => (person.value.birthday ? new Date(person.value.birthday) : null));

const realName = computed(() =>
  [person.value.firstName, person.value.lastName].flatMap((part) => part?.trim() || []).join(" "),
);

const {
  live: liveMatches,
  upcoming: upcomingMatches,
  past: pastMatches,
  pending: matchesPending,
  error: matchesError,
  refresh: refreshMatches,
} = useEntityMatches("player", staffId);

const {
  standIns,
  hasStandIns,
  pending: standInsPending,
  error: standInsError,
  refresh: refreshStandIns,
} = usePlayerStandIns(staffId);

const showStandInsSection = computed(
  () => standInsPending.value || Boolean(standInsError.value) || hasStandIns.value,
);

const { tab, tabItems } = useEntityTabs("player", () => localePath(staffPath(person.value.slug)));

const {
  live: liveEvents,
  upcoming: upcomingEvents,
  past: pastEvents,
  pending: eventsPending,
  error: eventsError,
  refresh: refreshEvents,
  trophies,
  won,
} = useStaffTournaments(staffId, staffContracts);

const description = computed(() => {
  const { name } = person.value;
  const contract = currentContract.value;

  return contract
    ? t("page.staff.slug.seoDescriptionCurrent", {
        name,
        role: t(`common.contractRole.${contract.role}`),
        team: contract.team.name,
      })
    : t("page.staff.slug.seoDescriptionWithName", { name });
});

setJsonLd("ld-json-person", () => {
  const { imageUrl, name, nationality, slug: staffSlug } = person.value;
  const contract = currentContract.value;
  const code = countryCode(nationality);

  return buildPerson({
    imageUrl,
    name,
    nationality: code ? countryName(code) : undefined,
    path: localePath(staffPath(staffSlug)),
    realName: realName.value,
    role: contract ? t(`common.contractRole.${contract.role}`) : undefined,
    team: contract
      ? { name: contract.team.name, path: localePath(teamPath(contract.team.slug)) }
      : undefined,
  });
});

setBreadcrumbs(() => [{ name: person.value.name, unlocalizedPath: staffPath(person.value.slug) }]);

setPageSeo({
  description,
  image: person.value.imageUrl || undefined,
  title: t("page.staff.slug.seoTitleWithName", { name: person.value.name }),
});
</script>

<template>
  <HubPageBody>
    <div class="w-full flex min-w-0 flex-col gap-8">
      <PlayerProfileHeader
        :player="person"
        :real-name="realName"
        :team="currentContract?.team ?? null"
        :no-team-label="t('page.staff.slug.noCurrentTeam')"
        :role="currentContract?.role ?? null"
        :birthday="birthday"
        :career="playerCareer"
      />

      <HubTabNav :items="tabItems" :ariaLabel="t('page.staff.slug.tabsLabel')" />

      <template v-if="tab === 'info'">
        <NewsLatest kind="player" :slug="person.slug" />
        <StaffFaqSection
          :person="person"
          :staff-contracts="staffContracts"
          :player-contracts="playerContracts"
          :trophies="trophies"
        />
      </template>

      <PlayerTeams v-else-if="tab === 'teams'" :contracts="staffContracts" :wins="won" />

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
        kind="staff"
        v-else-if="tab === 'events'"
        :upcoming-events="upcomingEvents"
        :past-events="pastEvents"
        :live-events="liveEvents"
        :pending="eventsPending"
        :has-error="Boolean(eventsError)"
        @retry="refreshEvents()"
      />

      <EarningsSection v-else-if="tab === 'earnings'" owner="player" :owner-id="staffId" />

      <EntityTrophyCabinet
        v-else
        kind="player"
        :trophies="trophies"
        :pending="eventsPending"
        :has-error="Boolean(eventsError)"
        @retry="refreshEvents()"
      />
    </div>
  </HubPageBody>
</template>
