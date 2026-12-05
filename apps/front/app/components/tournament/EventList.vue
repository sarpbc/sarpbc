<script lang="ts" setup>
import type { TournamentEventSummary } from "@sarpbc/types";

const { title = null } = defineProps<{
  events: TournamentEventSummary[];
  title?: string | null;
}>();
</script>

<template>
  <div v-if="events.length > 0" class="flex flex-col">
    <h4 v-if="title" class="mb-1 px-2 text-xs text-muted">
      {{ title }}
    </h4>
    <div class="flex flex-col">
      <TournamentEventRow v-for="event in events" :key="event.id" :event="event" />
    </div>
  </div>
</template>
