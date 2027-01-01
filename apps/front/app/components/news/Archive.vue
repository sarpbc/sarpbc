<script setup lang="ts">
import { NEWS_INDEX_PATH, newsIndexPath } from "@sarpbc/utils";

const NEWS_PER_PAGE = 50;

const { page } = defineProps<{
  page: number;
}>();

const { locale, t } = useI18n();
const localePath = useLocalePath();
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs } = useStructuredData();

const { data, error, refresh } = await useAsyncData(
  () => `news-index-${locale.value}-${page}`,
  () => getNewsArticles(NEWS_PER_PAGE, locale.value, page - 1),
  { watch: [locale, () => page] },
);

const articles = computed(() => data.value?.data ?? []);
const total = computed(() => data.value?.total ?? 0);

if (page > 1 && data.value && articles.value.length === 0) {
  throw createError({ fatal: true, message: t("page.news.index.notFound"), status: 404 });
}

setPageSeo({
  description: () => t("page.news.index.seoDescription"),
  title: () =>
    page > 1 ? t("page.news.index.seoTitlePage", { page }) : t("page.news.index.seoTitle"),
});

setBreadcrumbs(() => [{ name: t("general.news"), unlocalizedPath: NEWS_INDEX_PATH }]);
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ t("page.news.index.title") }}</template>
      <template v-if="total > 0" #meta>
        <span>{{ t("page.hub.headers.newsTotal", { count: total }) }}</span>
      </template>
    </HubPageHeader>

    <div>
      <HubCard v-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.news.error')" @retry="refresh()" />
      </HubCard>

      <HubCard v-else-if="articles.length > 0">
        <NewsRow v-for="article in articles" :key="article.id" :article />
      </HubCard>

      <HubCard v-else class="flex min-h-row-stack h-row-grid items-center">
        <SEmptyState
          icon="i-fluent-news-24-regular"
          :title="t('page.home.empty')"
          :hint="t('page.home.emptyHint')"
        />
      </HubCard>

      <HubPagination
        v-if="total > NEWS_PER_PAGE"
        :offset="(page - 1) * NEWS_PER_PAGE"
        :page-size="NEWS_PER_PAGE"
        :total
        :to="(offset) => localePath(newsIndexPath(offset / NEWS_PER_PAGE + 1))"
        class="mt-row"
      />
    </div>
  </div>
</template>
