<script lang="ts" setup>
import type { Team } from "@sarpbc/types";
import { teamPath } from "@sarpbc/utils";

const { team, formerName = null } = defineProps<{
  team: Team;
  formerName?: string | null;
}>();
</script>

<template>
  <SLink
    :to="$localePath(teamPath(team.slug))"
    class="interactive-surface flex min-h-9 min-w-0 items-center gap-2 rounded-control px-2 py-1.5 text-sm"
  >
    <TeamImg :team-name="team.name" :logo="team" size="xs" />
    <span class="flex min-w-0 flex-col">
      <span class="truncate font-medium text-highlighted">{{ team.name }}</span>
      <span v-if="formerName" class="truncate text-xs text-muted">
        {{ $t("general.formerly", { name: formerName }) }}
      </span>
    </span>
  </SLink>
</template>
