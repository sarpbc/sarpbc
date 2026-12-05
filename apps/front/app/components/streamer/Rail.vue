<script lang="ts" setup>
const TOP_STREAMERS = 5;

const { streamers } = useLiveStreamers();

const top = computed(() => streamers.value.slice(0, TOP_STREAMERS));
</script>

<template>
  <HubRail v-if="top.length > 0" :to="$localePath('/streamers')">
    <template #title>
      <MatchLiveDot />
      {{ $t("components.streamer.title") }}
    </template>
    <HubCard>
      <StreamerRow v-for="streamer in top" :key="streamer.login" :streamer />
    </HubCard>
  </HubRail>
</template>
