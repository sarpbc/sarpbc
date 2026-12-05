<script lang="ts" setup>
const { parts } = defineProps<{
  parts: readonly (string | null | undefined)[];
}>();

const items = computed(() => parts.filter((part): part is string => Boolean(part)));
</script>

<template>
  <span class="flex min-w-0 gap-x-3">
    <span v-for="(part, index) in items" :key="index" class="truncate">{{ part }}</span>
  </span>
</template>
