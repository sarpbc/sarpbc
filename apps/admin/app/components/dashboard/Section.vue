<script setup lang="ts">
defineProps<{
  title: string;
  status: "idle" | "pending" | "success" | "error";
  empty?: boolean;
  emptyLabel?: string;
  errorLabel: string;
}>();

defineEmits<{ retry: [] }>();
</script>

<template>
  <section class="flex min-w-0 flex-col gap-3">
    <h2 class="text-sm font-medium">{{ title }}</h2>

    <div v-if="status === 'pending' || status === 'idle'" class="flex flex-col gap-2">
      <SSkeleton v-for="n in 3" :key="n" class="h-10 w-full" />
    </div>

    <SErrorState v-else-if="status === 'error'" :message="errorLabel" @retry="$emit('retry')" />

    <p v-else-if="empty" class="rounded-surface bg-muted p-4 text-sm text-muted">
      {{ emptyLabel }}
    </p>

    <slot v-else />
  </section>
</template>
