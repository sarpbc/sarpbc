<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from "reka-ui";

import type { SelectOption } from "../types.ts";

const model = defineModel<string>({ required: true });

const { ariaLabel, items } = defineProps<{
  ariaLabel: string;
  items: readonly SelectOption<string>[];
}>();
</script>

<template>
  <TabsRoot v-model="model" activation-mode="manual" class="sb-tabs-root">
    <TabsList class="sb-tabs" :aria-label="ariaLabel">
      <TabsTrigger
        v-for="item in items"
        :key="item.value"
        :value="item.value"
        :disabled="item.disabled"
        class="sb-tabs__trigger"
      >
        {{ item.label }}
      </TabsTrigger>
    </TabsList>
  </TabsRoot>
</template>

<style scoped>
@layer components {
  .sb-tabs-root {
    min-width: 0;
    max-width: 100%;
  }

  .sb-tabs {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
    height: 1.75rem;
    padding: 0 0.625rem;
    border-radius: var(--sb-radius-control);
    box-shadow: inset 0 0 0 1px var(--sb-border);
  }

  .sb-tabs__trigger {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    height: 100%;
    padding: 0;
    white-space: nowrap;
    border: 0;
    background: none;
    color: var(--sb-text-muted);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
  }

  /* The slash sits inside the next trigger; equal margins keep it centered between labels. */
  .sb-tabs__trigger + .sb-tabs__trigger {
    margin-inline-start: 0.5rem;
  }

  .sb-tabs__trigger + .sb-tabs__trigger::before {
    margin-inline-end: 0.5rem;
    color: var(--sb-text-dimmed);
    font-weight: 400;
    content: "/";
  }

  @media (hover: hover) {
    .sb-tabs__trigger[data-state="inactive"]:hover {
      color: var(--sb-text);
    }
  }

  .sb-tabs__trigger[data-state="active"] {
    color: var(--sb-text-highlighted);
  }

  .sb-tabs__trigger:focus-visible {
    outline: 1px solid var(--sb-primary);
    outline-offset: 2px;
  }
}
</style>
