<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from "reka-ui";
import { useTemplateRef } from "vue";

import { useTabOverflow } from "../tab-overflow.ts";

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

const list = useTemplateRef<InstanceType<typeof TabsList>>("list");

// SAFETY: TabsList renders a single root element.
const listElement = () => list.value?.$el as HTMLElement | undefined;

const { measureOverflow, overflowEnd, overflowStart } = useTabOverflow(
  listElement,
  () => model.value,
);
</script>

<template>
  <TabsRoot v-model="model" activation-mode="manual" class="sb-tabs-root">
    <TabsList
      ref="list"
      class="sb-tabs"
      :data-variant="variant"
      :data-overflow-start="overflowStart || undefined"
      :data-overflow-end="overflowEnd || undefined"
      :aria-label="ariaLabel"
      @scroll.passive="measureOverflow"
    >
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
