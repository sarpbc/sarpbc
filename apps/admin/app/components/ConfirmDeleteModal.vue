<script setup lang="ts" generic="T">
import { getApiErrorMessage } from "@sarpbc/utils";

const target = defineModel<T | null>("target", { required: true });

const {
  remove,
  failedTitle = null,
  icon = "i-fluent-delete-24-regular",
} = defineProps<{
  title: string;
  confirmLabel: string;
  message: (item: T) => string;
  remove: (item: T) => Promise<void>;
  icon?: string;
  failedTitle?: string | null;
}>();

const emit = defineEmits<{ deleted: [] }>();

const reportError = useReportError();
const toast = useToast();
const isDeleting = ref(false);
const shown = shallowRef<T | null>(target.value);

watch(target, (item) => {
  if (item !== null) {
    shown.value = item;
  }
});

const open = computed({
  get: () => target.value !== null,
  set: (value) => {
    if (!value) {
      target.value = null;
    }
  },
});

const confirm = async () => {
  const item = target.value;

  if (item === null) {
    return;
  }

  isDeleting.value = true;

  try {
    await remove(item);
    target.value = null;
    emit("deleted");
  } catch (error) {
    if (failedTitle === null) {
      reportError(error);
    } else {
      toast.add({ color: "danger", title: getApiErrorMessage(error) ?? failedTitle });
    }
  } finally {
    isDeleting.value = false;
  }
};
</script>

<template>
  <SModal v-model:open="open" :title="title" :dismissible="!isDeleting">
    <template #body>
      <p>{{ shown === null ? "" : message(shown) }}</p>
    </template>
    <template #footer>
      <SButton :icon="icon" danger :label="confirmLabel" :loading="isDeleting" @click="confirm" />
      <SButton
        variant="secondary"
        :label="$t('common.cancel')"
        :disabled="isDeleting"
        @click="open = false"
      />
    </template>
  </SModal>
</template>
