<script lang="ts" setup>
import type { NewsFeedEntry } from "~/utils/news-feed";

const { entry } = defineProps<{
  entry: NewsFeedEntry;
}>();
</script>

<template>
  <NewsWeekRow v-if="entry.kind === 'shortWeek'" :week="entry.week" :latest="entry.latest" />
  <NewsRow v-else :article="entry.article" />
</template>
