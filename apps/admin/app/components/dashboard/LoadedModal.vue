<script lang="ts" setup>
const { prefix, load } = defineProps<{
  title: string;
  size: "lg" | "xl";
  prefix: string;
  load: () => Promise<void>;
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const loading = ref(false);
const loadFailed = ref(false);

const reload = async () => {
  loading.value = true;
  loadFailed.value = false;

  try {
    await load();
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
};

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      void reload();
    }
  },
  { immediate: true },
);
</script>

<template>
  <SModal v-model:open="open" :title="title" :description="t(`${prefix}.description`)" :size="size">
    <template #body>
      <p v-if="loading" class="text-sm text-muted" aria-live="polite">
        {{ t(`${prefix}.loading`) }}
      </p>

      <div v-else-if="loadFailed" class="flex flex-col items-start gap-2">
        <p class="text-sm text-error">{{ t(`${prefix}.loadError`) }}</p>
        <SButton variant="secondary" size="sm" :label="t(`${prefix}.retry`)" @click="reload" />
      </div>

      <slot v-else />
    </template>

    <template #footer>
      <div class="flex w-full flex-row flex-wrap justify-between gap-2">
        <slot name="secondary" :blocked="loading || loadFailed" />
        <div class="flex flex-row gap-2">
          <SButton variant="tertiary" :label="t(`${prefix}.cancel`)" @click="open = false" />
          <slot name="save" :blocked="loading || loadFailed" />
        </div>
      </div>
    </template>
  </SModal>
</template>
