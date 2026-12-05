<script setup lang="ts">
import { distinctStageName, stageMatchesPath } from "@sarpbc/utils";
import type { Match } from "~/types/matches";

const { match } = defineProps<{ match: Match }>();

const round = computed(() => (match.name.includes(": ") ? match.name.split(": ")[0] : null));
const stage = computed(() => distinctStageName(match.tournament));
</script>

<template>
  <div class="flex min-w-0 flex-col items-center gap-1 text-center">
    <SLink
      :to="$localePath(stageMatchesPath(match.tournament.event.slug, match.tournament.slug))"
      class="max-w-full truncate text-sm"
    >
      {{ match.tournament.event.name }}
    </SLink>
    <HubMeta
      v-if="stage || round"
      :parts="[stage, round]"
      class="max-w-full justify-center text-xs text-muted"
    />
  </div>
</template>
