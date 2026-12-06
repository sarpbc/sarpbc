<script lang="ts" setup>
const { t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const localePath = useLocalePath();
const route = useRoute();

if (route.query.tab === "past") {
  await navigateTo({
    path: localePath("/results"),
    query: offsetPageQuery(parseRouteOffset(route.query.offset)),
  });
}

setPageSeo({
  description: t("page.matches.seo.description"),
  title: t("page.matches.seo.title"),
});
</script>

<template>
  <MatchListDirectory kind="schedule" />
</template>
