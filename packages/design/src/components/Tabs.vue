<script setup lang="ts">
import { TabsList, TabsRoot, TabsTrigger } from "reka-ui";
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";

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
const overflowStart = ref(false);
const overflowEnd = ref(false);

// SAFETY: TabsList renders a single root element.
const listElement = () => list.value?.$el as HTMLElement | undefined;

const measureOverflow = () => {
  const element = listElement();

  if (!element) {
    return;
  }

  const scrolled = Math.abs(element.scrollLeft);

  overflowStart.value = scrolled > 1;
  overflowEnd.value = scrolled + element.clientWidth < element.scrollWidth - 1;
};

const revealActive = () => {
  const element = listElement();
  const active = element?.querySelector<HTMLElement>('[data-state="active"]');

  if (!element || !active) {
    return;
  }

  const offset = active.getBoundingClientRect().left - element.getBoundingClientRect().left;

  element.scrollLeft += offset - (element.clientWidth - active.offsetWidth) / 2;
};

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  revealActive();
  measureOverflow();

  const element = listElement();

  if (element) {
    resizeObserver = new ResizeObserver(measureOverflow);
    resizeObserver.observe(element);
  }
});

onBeforeUnmount(() => resizeObserver?.disconnect());

watch(model, async () => {
  await nextTick();
  revealActive();
});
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
