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

const hasPlayerCareer = computed(() =>
  (staff.value?.contracts ?? []).some((contract) => !isStaffContractRole(contract.role)),
);

const realName = computed(() =>
  [person.value.firstName, person.value.lastName].flatMap((part) => part?.trim() || []).join(" "),
);

const {
  live: liveEvents,
  upcoming: upcomingEvents,
  past: pastEvents,
  pending: eventsPending,
  error: eventsError,
  refresh: refreshEvents,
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
      <HubCrossCard class="@container w-full min-w-0">
        <div
          class="grid w-full min-w-0 grid-cols-[6rem_minmax(0,1fr)] gap-x-4 self-stretch px-2 @lg:grid-cols-[15rem_minmax(0,1fr)] @lg:grid-rows-[auto_1fr] @lg:gap-x-0 @lg:px-0"
        >
          <div
            class="flex aspect-square items-center justify-center self-start overflow-hidden bg-muted @lg:row-span-2"
          >
            <NuxtImg
              v-if="person.imageUrl"
              :src="person.imageUrl"
              :alt="person.name"
              width="480"
              height="480"
              sizes="96px sm:240px"
              preload
              class="h-full w-full object-cover"
            />
            <PlayerImg v-else :player-name="person.name" size="xl" />
          </div>
          <div class="flex min-w-0 flex-col gap-1 self-center @lg:self-start @lg:px-6 @lg:pt-6">
            <span class="text-xs text-muted">{{ t("page.staff.slug.kicker") }}</span>
            <h1
              class="mt-1 text-3xl font-medium tracking-tight text-highlighted text-balance wrap-anywhere"
            >
              {{ person.name }}
            </h1>
            <div
              v-if="person.nationality || realName"
              class="flex min-w-0 flex-row items-center gap-2"
            >
              <FlagIcon :nationality="person.nationality" size="md" />
              <span v-if="realName" class="truncate text-sm text-muted">{{ realName }}</span>
            </div>
          </div>
          <dl
            class="col-span-2 flex min-w-0 flex-col pt-4 @lg:col-span-1 @lg:self-end @lg:px-6 @lg:pt-7 @lg:pb-2"
          >
            <div
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.staff.slug.currentTeam") }}</dt>
              <dd class="min-w-0 flex justify-end">
                <SLink
                  v-if="currentContract"
                  :to="$localePath(teamPath(currentContract.team.slug))"
                  class="inline-flex items-center gap-2 min-w-0 text-sm font-medium"
                >
                  <TeamImg
                    :team-name="currentContract.team.name"
                    :logo="currentContract.team"
                    size="xs"
                  />
                  <span class="truncate">{{ currentContract.team.name }}</span>
                </SLink>
                <span v-else class="text-sm text-muted">
                  {{ t("page.staff.slug.noCurrentTeam") }}
                </span>
              </dd>
            </div>
            <div
              v-if="currentContract"
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">{{ t("page.staff.slug.role") }}</dt>
              <dd class="min-w-0 text-sm font-medium">
                {{ t(`common.contractRole.${currentContract.role}`) }}
              </dd>
            </div>
            <div
              v-if="hasPlayerCareer"
              class="flex h-row min-w-0 flex-row items-center justify-between gap-3 border-t border-separator"
            >
              <dt class="text-sm text-muted shrink-0">
                {{ t("page.staff.slug.playerCareer") }}
              </dt>
              <dd class="min-w-0">
                <SLink :to="$localePath(playerPath(person.slug))" class="text-sm font-medium">
                  {{ t("page.staff.slug.viewPlayerProfile") }}
                </SLink>
              </dd>
            </div>
          </dl>
        </div>
      </HubCrossCard>

      <StaffTimeline :contracts="staffContracts" />

      <EntityEventsSection
        kind="staff"
        :upcoming-events="upcomingEvents"
        :past-events="pastEvents"
        :live-events="liveEvents"
        :pending="eventsPending"
        :has-error="Boolean(eventsError)"
        @retry="refreshEvents()"
      />
    </div>
  </HubPageBody>
</template>
