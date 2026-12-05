<script setup lang="ts">
const { localeProperties } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const colorMode = useColorMode();

setPageSeo();

useSearchAgentTool();

useGoToShortcuts();

useHead({
  htmlAttrs: {
    lang: computed(() => localeProperties.value.language),
  },
  link: [{ href: "/favicon.ico", rel: "icon" }],
  meta: [
    {
      content: computed(() => (colorMode.value === "dark" ? "#020305" : "#ffffff")),
      name: "theme-color",
    },
  ],
});
</script>

<template>
  <SToaster>
    <NuxtLoadingIndicator color="var(--ui-primary)" :height="2" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </SToaster>
</template>
