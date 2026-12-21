<script lang="ts" setup>
import type { TournamentPlayerStatsTeam } from "@sarpbc/types";
import { teamPath } from "@sarpbc/utils";

const { team, compact = false } = defineProps<{
  team: TournamentPlayerStatsTeam;
  compact?: boolean;
}>();

const nameClass = computed(() => (compact ? "truncate @max-4xl:sr-only" : "truncate"));
</script>

<template>
  <SLink
    v-if="team.slug"
    :to="$localePath(teamPath(team.slug))"
    :title="team.name"
    class="relative z-1 flex min-w-0 items-center gap-2"
  >
    <TeamImg :team-name="team.name" :logo="team" size="xs" decorative />
    <span :class="nameClass">{{ team.name }}</span>
  </SLink>
  <span v-else :title="team.name" class="flex min-w-0 items-center gap-2 text-muted">
    <TeamImg :team-name="team.name" :logo="team" size="xs" decorative />
    <span :class="nameClass">{{ team.name }}</span>
  </span>
</template>
