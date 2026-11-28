<script lang="ts" setup>
const value = defineModel<string>({ required: true });
const { current } = defineProps<{ current: string | null; disabled?: boolean }>();

const { t } = useI18n();
const { sourceUrlError } = useSourceUrl();
</script>

<template>
  <SFormField
    :label="t('source.correction.label')"
    :description="
      current ? t('source.correction.reuseCurrent') : t('source.correction.needsSource')
    "
    :error="sourceUrlError(value)"
  >
    <SInput
      v-model="value"
      type="url"
      class="w-full"
      spellcheck="false"
      autocomplete="off"
      placeholder="https://…"
      :disabled="disabled"
    />
    <template #help>
      <SourceLink :url="current" />
    </template>
  </SFormField>
</template>
