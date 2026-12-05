<script lang="ts" setup>
const { tone } = defineProps<{
  tone: "success" | "warning" | "accented";
}>();

const toneClass = computed(() => {
  switch (tone) {
    case "success": {
      return "bg-green-bg text-green-text";
    }

    case "warning": {
      return "bg-amber-bg text-amber-text";
    }

    case "accented": {
      return "text-dimmed";
    }

    default: {
      const _exhaustive: never = tone;

      return _exhaustive;
    }
  }
});
</script>

<template>
  <div
    class="flex size-7 items-center justify-center rounded-control font-mono text-sm font-medium"
    :class="toneClass"
    aria-hidden="true"
  >
    A
  </div>
</template>
