<script lang="ts" setup>
import { countryCode, countryPath, teamPath } from "@sarpbc/utils";
import type { ContractRole, Player, TeamSummary } from "@sarpbc/types";

const {
  player,
  realName,
  team,
  noTeamLabel,
  role,
  birthday = null,
  career,
} = defineProps<{
  player: Player;
  realName: string;
  team: TeamSummary | null;
  noTeamLabel: string;
  role: ContractRole | null;
  birthday?: Date | null;
  career: { label: string; to: string } | null;
}>();

const { t, locale } = useI18n();
const countryName = useCountryName();

const mediumDate = computed(() => mediumDateFormatter(locale.value));
const nationalityCode = computed(() => countryCode(player.nationality));
</script>

<template>
  <HubCrossCard class="w-full min-w-0">
    <div class="flex w-full min-w-0 flex-col gap-4 px-2 py-4">
      <div class="flex min-w-0 items-center gap-4">
        <PlayerImg :player-name="player.name" :img="player.imageUrl" size="avatar" priority />
        <div class="flex min-w-0 flex-col gap-1">
          <h1 class="text-3xl font-medium tracking-tight text-highlighted wrap-anywhere">
            {{ player.name }}
          </h1>
          <div
            v-if="player.nationality || realName"
            class="flex min-w-0 flex-row items-center gap-2"
          >
            <SLink
              v-if="nationalityCode"
              :to="$localePath(countryPath(nationalityCode))"
              :aria-label="countryName(nationalityCode)"
              class="inline-flex shrink-0"
            >
              <FlagIcon :nationality="nationalityCode" size="md" />
            </SLink>
            <FlagIcon v-else :nationality="player.nationality" size="md" />
            <span v-if="realName" class="truncate text-sm text-muted">{{ realName }}</span>
          </div>
        </div>
      </div>
      <div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        <SLink
          v-if="team"
          :to="$localePath(teamPath(team.slug))"
          class="inline-flex min-w-0 items-center gap-2 font-medium text-default"
        >
          <TeamImg :team-name="team.name" :logo="team" size="xs" />
          <span class="truncate">{{ team.name }}</span>
        </SLink>
        <span v-else class="shrink-0">{{ noTeamLabel }}</span>
        <span v-if="role && role !== 'active'" class="shrink-0">
          {{ t(`common.contractRole.${role}`) }}
        </span>
        <STooltip v-if="birthday" align="center" side="top" :text="mediumDate.format(birthday)">
          <span class="shrink-0 tabular-nums">
            {{ t("page.player.slug.xYears", { years: getAgeFromBirthday(birthday) }) }}
          </span>
        </STooltip>
        <SLink v-if="career" :to="career.to" class="ml-auto shrink-0">{{ career.label }}</SLink>
      </div>
    </div>
  </HubCrossCard>
</template>
