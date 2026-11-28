<script lang="ts" setup>
defineProps<{ url: string | null }>();
</script>

<template>
  <SLink
    v-if="url"
    variant="secondary"
    :to="url"
    external
    target="_blank"
    class="block truncate text-sm"
  >
    {{ url }}
  </SLink>
  <span v-else class="text-sm text-muted">{{ $t("source.none") }}</span>
</template>
