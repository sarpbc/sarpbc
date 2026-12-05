<script lang="ts" setup>
import type { Player } from "@sarpbc/types";
import { playerPath } from "@sarpbc/utils";

const { player } = defineProps<{ player: Player }>();
</script>

<template>
  <SLink
    :to="$localePath(playerPath(player.slug))"
    class="interactive-surface flex h-9 min-w-0 items-center gap-2 rounded-control px-2 text-sm font-medium text-highlighted"
  >
    <FlagIcon :nationality="player.nationality" class="shrink-0" />
    <span class="truncate">{{ player.name }}</span>
  </SLink>
</template>
