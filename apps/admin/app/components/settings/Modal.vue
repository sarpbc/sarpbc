<script setup lang="ts">
const open = defineModel<boolean>("open", { required: true });

const { t, locale, locales, setLocale } = useI18n();
const colorMode = useColorMode();
const reportError = useReportError();

const languageItems = computed(() =>
  locales.value.map((option) => ({ label: option.name ?? option.code, value: option.code })),
);

const themeItems = computed(() => [
  { label: t("settings.system"), value: "system" },
  { label: t("settings.light"), value: "light" },
  { label: t("settings.dark"), value: "dark" },
]);

const changeLanguage = async (code: string | null) => {
  const next = locales.value.find((option) => option.code === code);

  if (!next) {
    return;
  }

  try {
    await setLocale(next.code);
  } catch (error_) {
    reportError(error_, t("settings.languageFailed"));
  }
};

const changeTheme = (preference: string | null) => {
  if (preference !== null) {
    colorMode.preference = preference;
  }
};
</script>

<template>
  <SModal v-model:open="open" :title="$t('settings.title')">
    <template #body>
      <div class="flex flex-col gap-6">
        <SFormField :label="$t('settings.language')">
          <SRadioGroup
            :model-value="locale"
            :items="languageItems"
            @update:model-value="changeLanguage"
          />
        </SFormField>
        <SFormField :label="$t('settings.theme')">
          <SRadioGroup
            :model-value="colorMode.preference"
            :items="themeItems"
            @update:model-value="changeTheme"
          />
        </SFormField>
      </div>
    </template>
  </SModal>
</template>
