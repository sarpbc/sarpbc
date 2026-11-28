<script lang="ts" setup>
import { uiLocale } from "@sarpbc/utils";
import type { UiLocale } from "@sarpbc/utils";
import type { SelectOption } from "@sarpbc/design";

const { locale, locales, setLocale, t } = useI18n();

const options = computed<SelectOption<UiLocale>[]>(() =>
  locales.value.map(({ code, name }) => ({
    ariaLabel: name ?? code,
    label: code.toUpperCase(),
    value: code,
  })),
);

const current = computed<UiLocale>({
  get: () => uiLocale(locale.value),
  set: (code) => {
    if (code !== locale.value) {
      void setLocale(code);
    }
  },
});
</script>

<template>
  <SRadioGroup
    :model-value="current"
    :items="options"
    orientation="horizontal"
    :aria-label="t('components.header.language')"
    @update:model-value="$event !== null && (current = $event)"
  />
</template>
