<script setup lang="ts">
import type { Match } from "~/types/matches";

const { locale } = useI18n();

const { match } = defineProps<{ match: Match }>();
</script>

<template>
  <div class="flex flex-col items-center gap-1 text-center text-sm text-muted text-pretty">
    <template v-if="match.beginAt">
      <p class="text-3xl font-medium text-highlighted tabular-nums">
        <NuxtTime :datetime="match.beginAt" :locale time-style="short" />
      </p>
      <p class="tabular-nums">
        <NuxtTime :datetime="match.beginAt" :locale date-style="medium" />
      </p>
    </template>
  </div>
</template>
