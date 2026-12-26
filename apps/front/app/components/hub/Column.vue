<script setup lang="ts">
type HubColumnVariant = "rail" | "main";

const {
  as = "div",
  variant = "main",
  class: className = null,
} = defineProps<{
  as?: string;
  variant?: HubColumnVariant;
  class?: string | null;
}>();

const variantClass = computed(() => {
  switch (variant) {
    case "rail": {
      return "mt-4 md:mt-0";
    }

    case "main": {
      return "";
    }

    default: {
      const _exhaustive: never = variant;

      return _exhaustive;
    }
  }
});
</script>

<template>
  <component :is="as" :class="['flex w-full min-w-0 flex-col', variantClass, className]">
    <slot />
  </component>
</template>
