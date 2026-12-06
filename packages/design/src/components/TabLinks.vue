<script setup lang="ts">
import { useDesignAdapters } from "../adapters.ts";

import type { TabLink, TabVariant } from "../types.ts";

const {
  ariaLabel,
  items,
  variant = "primary",
} = defineProps<{
  ariaLabel: string;
  items: readonly TabLink[];
  variant?: TabVariant;
}>();

const adapters = useDesignAdapters();
</script>

<template>
  <nav :aria-label="ariaLabel" class="sb-tabs-root">
    <ul class="sb-tabs" :data-variant="variant">
      <li v-for="item in items" :key="item.label" class="sb-tabs__item">
        <component
          :is="adapters.link"
          :to="item.to"
          :aria-current="item.active ? 'page' : undefined"
          :data-state="item.active ? 'active' : 'inactive'"
          class="sb-tabs__trigger"
        >
          {{ item.label }}
        </component>
      </li>
    </ul>
  </nav>
</template>

<style src="../styles/tabs.css"></style>
