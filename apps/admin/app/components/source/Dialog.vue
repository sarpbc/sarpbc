<script lang="ts" setup>
const { name, sourceUrl, required, save } = defineProps<{
  name: string;
  sourceUrl: string | null;
  required?: boolean;
  save: (sourceUrl: string | null) => Promise<void>;
}>();

const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{ saved: [] }>();

const { t } = useI18n();
const toast = useToast();
const reportError = useReportError();
const { normalizeSourceUrl, sourceUrlError } = useSourceUrl();

const value = ref(sourceUrl ?? "");
const saving = ref(false);

const blocked = computed(
  () => !!sourceUrlError(value.value) || (required && normalizeSourceUrl(value.value) === null),
);

watch(open, (isOpen) => {
  if (isOpen) {
    value.value = sourceUrl ?? "";
  }
});

const submit = async () => {
  saving.value = true;

  try {
    await save(normalizeSourceUrl(value.value));
    toast.add({ color: "success", title: t("source.saved") });
    open.value = false;
    emit("saved");
  } catch (error) {
    reportError(error, t("source.saveError"));
  } finally {
    saving.value = false;
  }
};
</script>

<template>
  <SModal
    v-model:open="open"
    :title="t('source.title', { name })"
    :description="required ? t('source.descriptionRequired') : t('source.description')"
    :dismissible="!saving"
  >
    <template #body>
      <SFormField
        :label="t('common.sourceUrl')"
        :required="required"
        :error="sourceUrlError(value)"
      >
        <SInput v-model="value" type="url" autocomplete="off" class="w-full" />
        <template #help>
          <SourceLink :url="sourceUrl" />
        </template>
      </SFormField>
    </template>

    <template #footer>
      <div class="flex w-full flex-row justify-end gap-2">
        <SButton
          variant="tertiary"
          :label="t('common.cancel')"
          :disabled="saving"
          @click="open = false"
        />
        <SButton :label="t('source.save')" :loading="saving" :disabled="blocked" @click="submit" />
      </div>
    </template>
  </SModal>
</template>
