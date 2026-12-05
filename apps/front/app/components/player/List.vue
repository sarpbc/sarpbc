<script lang="ts" setup>
import type { Player } from "@sarpbc/types";

interface Props {
  players: Player[];
  title?: string;
}

defineProps<Props>();
</script>

<template>
  <div v-if="players.length > 0" class="flex flex-col">
    <h4 v-if="title" class="mb-1 px-2 text-xs text-muted">
      {{ title }}
    </h4>
    <div class="flex flex-col">
      <PlayerRow v-for="player in players" :key="player.id" :player="player" />
    </div>
  </div>
</template>
