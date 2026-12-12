<script setup lang="ts">
import type { Component } from "vue";

import { useDesignAdapters } from "../adapters.ts";

import type { MenuItem } from "../types.ts";

const { group, item, items, separator } = defineProps<{
  group: Component;
  item: Component;
  items: readonly (readonly MenuItem[])[];
  separator: Component;
}>();

const adapters = useDesignAdapters();
</script>

<template>
  <template v-for="(entries, index) in items" :key="index">
    <component :is="separator" v-if="index > 0" class="sb-menu__separator" />
    <component :is="group">
      <component
        :is="item"
        v-for="entry in entries"
        :key="entry.label"
        class="sb-menu__item"
        :data-danger="entry.danger || undefined"
        :disabled="entry.disabled"
        @select="entry.onSelect"
      >
        <component
          :is="adapters.icon"
          v-if="entry.icon !== undefined"
          :name="entry.icon"
          class="sb-menu__icon"
        />
        <span class="sb-menu__label">{{ entry.label }}</span>
      </component>
    </component>
  </template>
</template>
