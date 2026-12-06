<script lang="ts" setup>
import { selectActiveRosterPlayers, teamPath, teamRosterPath } from "@sarpbc/utils";
import type { TabLink } from "@sarpbc/design";
import type { Team } from "@sarpbc/types";

const { team, onRoster = false } = defineProps<{
  team: Team;
  onRoster?: boolean;
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const activeRoster = computed(() => selectActiveRosterPlayers(team.players));

const nationalities = computed(() =>
  activeRoster.value
    .map((player) => player.nationality)
    .filter((nationality): nationality is string => Boolean(nationality?.trim())),
);

const { tabItems: profileTabs } = useEntityTabs(
  "team",
  () => localePath(teamPath(team.slug)),
  !onRoster,
);

const tabItems = computed(() => {
  const items: TabLink[] = [...profileTabs.value];

  return items.toSpliced(1, 0, {
    active: onRoster,
    label: t("page.team.slug.tabs.roster"),
    to: localePath(teamRosterPath(team.slug)),
  });
});
</script>

<template>
  <HubCrossCard class="w-full min-w-0">
    <div class="flex w-full min-w-0 flex-row items-center gap-6 px-6 py-8">
      <TeamImg class="shrink-0" :team-name="team.name" :logo="team" size="lg" priority />
      <div class="flex min-w-0 flex-col items-start gap-1">
        <span class="text-xs text-muted">{{ t("page.team.slug.kicker") }}</span>
        <h1 class="text-3xl font-medium tracking-tight text-highlighted text-balance wrap-anywhere">
          {{ team.name }}
        </h1>
        <FlagNationalities
          v-if="nationalities.length > 0"
          :nationalities="nationalities"
          size="md"
          :fallback-to-continent="true"
        />
      </div>
    </div>
  </HubCrossCard>

  <TeamRosterSection v-if="!onRoster" :players="activeRoster" />

  <HubTabNav :items="tabItems" :ariaLabel="t('page.team.slug.tabsLabel')" />
</template>
