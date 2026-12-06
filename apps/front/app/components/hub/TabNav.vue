<script setup lang="ts">
import type { TabLink } from "@sarpbc/design";

const { items, ariaLabel } = defineProps<{
  items: TabLink[];
  ariaLabel: string;
}>();

usePageOptionAgentTool({
  choose: async (label) => {
    const item = items.find((candidate) => candidate.label === label);

    if (item) {
      await navigateTo(item.to);
    }
  },
  control: () => ariaLabel,
  current: () => items.find((item) => item.active)?.label,
  options: () => items.map((item) => ({ label: item.label, value: item.label })),
});
</script>

<template>
  <div class="flex h-row w-full items-center justify-center px-2">
    <STabLinks :items="items" :ariaLabel="ariaLabel" />
  </div>
</template>
