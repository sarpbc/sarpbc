<script lang="ts" setup>
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();

setPageSeo({
  description: t("page.results.seo.description"),
  title: t("page.results.seo.title"),
});
</script>

<template>
  <MatchListDirectory kind="results" />
</template>
