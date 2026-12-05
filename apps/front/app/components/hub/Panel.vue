<script lang="ts" setup>
import type { VNode } from "vue";

const { as = "section", title = null } = defineProps<{
  as?: string;
  title?: string | null;
}>();

const slots = defineSlots<{
  default?: () => VNode[];
  title?: () => VNode[];
  actions?: () => VNode[];
}>();
</script>

<template>
  <component :is="as" class="overflow-hidden rounded-control border border-default">
    <div
      v-if="title || slots.title || slots.actions"
      class="flex h-row-dense min-w-0 items-center gap-2 bg-elevated"
      :class="slots.actions ? 'pr-1.5 pl-3' : 'px-3'"
    >
      <slot name="title">
        <h2 class="truncate text-sm font-medium text-highlighted">{{ title }}</h2>
      </slot>
      <div v-if="slots.actions" class="ml-auto flex shrink-0 items-center">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </component>
</template>
