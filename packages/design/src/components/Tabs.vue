<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from "reka-ui";

import type { SelectOption, TabVariant } from "../types.ts";

const model = defineModel<string>({ required: true });

const {
  ariaLabel,
  items,
  variant = "primary",
} = defineProps<{
  ariaLabel: string;
  items: readonly SelectOption<string>[];
  variant?: TabVariant;
}>();
</script>

<template>
  <TabsRoot v-model="model" activation-mode="manual" class="sb-tabs-root">
    <TabsList class="sb-tabs" :data-variant="variant" :aria-label="ariaLabel">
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

<style src="../styles/tabs.css"></style>
