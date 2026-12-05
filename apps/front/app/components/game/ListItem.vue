<script setup lang="ts">
import type { Game } from "~/utils/games";

const { game } = defineProps<{
  game: Game;
}>();
</script>

<template>
  <HubListItem :to="$localePath(game.to)" class="gap-3">
    <span class="flex size-9 shrink-0 items-center justify-center rounded-surface bg-muted">
      <Icon :name="game.icon" class="size-5 text-highlighted" aria-hidden="true" />
    </span>
    <span class="flex min-w-0 flex-col">
      <span class="truncate text-sm font-medium text-highlighted">{{ $t(game.title) }}</span>
      <span class="truncate text-xs text-muted">{{ $t(game.description) }}</span>
    </span>
  </HubListItem>
</template>
