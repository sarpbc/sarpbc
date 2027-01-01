<script setup lang="ts">
import { MAX_PAGE_SIZE } from "@sarpbc/utils";
import { buildOrganization } from "~/utils/structuredData/organization";
import { buildWebSite } from "~/utils/structuredData/web-site";
import { buildNewsFeed, feedEntryKey, groupNewsFeedByMonth } from "~/utils/news-feed";

const HOMEPAGE_NEWS_LIMIT = 30;

const { locale, t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const { setJsonLd } = useStructuredData();

setPageSeo({
  description: t("page.home.seo.description"),
  title: t("page.home.seo.title"),
});

setJsonLd("ld-json-organization", () =>
  buildOrganization({
    description: t("page.home.seo.description"),
  }),
);

setJsonLd("ld-json-website", () =>
  buildWebSite({
    description: t("page.home.seo.description"),
  }),
);

const newsLimit = ref(HOMEPAGE_NEWS_LIMIT);

const {
  data: newsPage,
  pending: newsPending,
  error: newsError,
  refresh: refreshNews,
} = await useAsyncData(
  () => `homepage-news-${locale.value}`,
  () => getNewsArticles(newsLimit.value, locale.value),
  { watch: [locale, newsLimit] },
);

const newsItems = computed(() => newsPage.value?.data ?? []);
const feed = computed(() => buildNewsFeed(newsItems.value));

const hasMoreNews = computed(
  () => newsLimit.value < MAX_PAGE_SIZE && (newsPage.value?.total ?? 0) > newsItems.value.length,
);

const months = computed(() => groupNewsFeedByMonth(feed.value));
const firstMonth = computed(() => months.value[0] ?? null);
const laterMonths = computed(() => months.value.slice(1));

const monthLabel = (month: Date) =>
  new Intl.DateTimeFormat(locale.value, {
    month: "long",
    year: month.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(month);

const loadMoreNews = () => {
  if (!hasMoreNews.value || newsPending.value) {
    return;
  }

  newsLimit.value = Math.min(newsLimit.value + HOMEPAGE_NEWS_LIMIT, MAX_PAGE_SIZE);
};

const { data: activePickemTournament } = await useLazyAsyncData(
  "active-pickem-tournament",
  async () => await getActivePickemTournament(),
);
</script>

<template>
  <div class="w-full flex flex-col">
    <h1 class="sr-only">{{ $t("page.home.seo.heading") }}</h1>
    <MatchMobileHomeStrip />
    <div class="w-full flex flex-col" :class="{ 'gap-4': Boolean(activePickemTournament) }">
      <PickemPromoBanner
        v-if="activePickemTournament"
        :tournament="activePickemTournament"
        variant="homepage"
      />
      <template v-if="firstMonth">
        <HubRail :caption="activePickemTournament ? 'section' : 'lead'">
          <template #caption>
            <h2 class="first-letter:uppercase">{{ monthLabel(firstMonth.month) }}</h2>
          </template>
          <HubCard>
            <NewsFeedRow v-for="entry in firstMonth.entries" :key="feedEntryKey(entry)" :entry />
          </HubCard>
        </HubRail>
        <TransferLatest class="mt-12 md:hidden" />
        <HubRail v-for="group in laterMonths" :key="group.month.getTime()" class="mt-4">
          <template #caption>
            <h2 class="first-letter:uppercase">{{ monthLabel(group.month) }}</h2>
          </template>
          <HubCard>
            <NewsFeedRow v-for="entry in group.entries" :key="feedEntryKey(entry)" :entry />
          </HubCard>
        </HubRail>
        <div v-if="hasMoreNews" class="mt-8 flex justify-center">
          <SButton
            variant="secondary"
            :loading="newsPending"
            :label="newsPending ? $t('common.loading') : $t('page.home.loadMore')"
            @click="loadMoreNews"
          />
        </div>
      </template>
      <HubRail
        v-else
        :caption="activePickemTournament ? 'none' : 'lead'"
        :title="activePickemTournament ? undefined : $t('page.home.latest')"
      >
        <HubCard class="flex min-h-row-stack h-row-grid items-center">
          <SErrorState v-if="newsError" :message="$t('page.home.error')" @retry="refreshNews()" />
          <SEmptyState
            v-else
            icon="i-fluent-news-24-regular"
            :title="$t('page.home.empty')"
            :hint="$t('page.home.emptyHint')"
          />
        </HubCard>
      </HubRail>
    </div>
  </div>
</template>
