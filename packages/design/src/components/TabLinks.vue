<script setup lang="ts">
import { useTemplateRef } from "vue";

import { useDesignAdapters } from "../adapters.ts";
import { useTabOverflow } from "../tab-overflow.ts";

import type { TabLink } from "../types.ts";

const { ariaLabel, items } = defineProps<{
  ariaLabel: string;
  items: readonly TabLink[];
}>();

const adapters = useDesignAdapters();

const list = useTemplateRef<HTMLUListElement>("list");

const { measureOverflow, overflowEnd, overflowStart } = useTabOverflow(
  () => list.value,
  () => items.find(({ active }) => active)?.label,
);
</script>

<template>
  <nav :aria-label="ariaLabel" class="sb-tabs-root">
    <ul
      ref="list"
      class="sb-tabs"
      data-variant="primary"
      :data-overflow-start="overflowStart || undefined"
      :data-overflow-end="overflowEnd || undefined"
      @scroll.passive="measureOverflow"
    >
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
