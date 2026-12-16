<script lang="ts" setup>
const { controls } = defineProps<{
  controls: {
    id: string;
    label: string;
    options: { label: string; value: string }[];
    selected: string;
    choose: (value: string) => Promise<void>;
  }[];
}>();
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <SSelect
      v-for="control in controls"
      :key="control.id"
      :model-value="control.selected"
      :items="control.options"
      :aria-label="control.label"
      class="w-auto max-w-full min-w-36"
      @update:model-value="control.choose(String($event))"
    />
  </div>
</template>
