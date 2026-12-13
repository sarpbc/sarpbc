<script lang="ts" setup>
const { name } = defineProps<{ name: string }>();

const HUES = [
  "bg-red-solid text-red-contrast",
  "bg-orange-solid text-orange-contrast",
  "bg-amber-solid text-amber-contrast",
  "bg-green-solid text-green-contrast",
  "bg-teal-solid text-teal-contrast",
  "bg-blue-solid text-blue-contrast",
  "bg-violet-solid text-violet-contrast",
  "bg-pink-solid text-pink-contrast",
] as const;

const hue = computed(() => {
  const hash = [...name].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) % 997, 0);

  return HUES[hash % HUES.length];
});
</script>

<template>
  <!-- design-token: initials are capital letters -->
  <span
    aria-hidden="true"
    class="grid size-5 shrink-0 place-items-center rounded-full text-xs font-medium uppercase"
    :class="hue"
  >
    {{ name.charAt(0) }}
  </span>
</template>
