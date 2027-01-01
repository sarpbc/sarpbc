<script setup lang="ts">
import { NEWS_INDEX_PATH } from "@sarpbc/utils";

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();

const page = computed(() => Number(route.params.page));

if (!Number.isInteger(page.value) || page.value < 1) {
  throw createError({ fatal: true, message: t("page.news.index.notFound"), status: 404 });
}

if (page.value === 1) {
  await redirectToCanonical(route, localePath(NEWS_INDEX_PATH));
}
</script>

<template>
  <NewsArchive :page />
</template>
