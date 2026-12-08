<script setup lang="ts">
import { contentLocale, isoWeekIdFromDate, isoWeekUtcRange, parseIsoWeekId } from "@sarpbc/utils";
import { NEWS_PROSE_CLASS } from "~/utils/news-prose-class";

definePageMeta({ editorial: true });

const { locale, t } = useI18n();
const { setPageSeo } = useSarpbcSeo();
const route = useRoute();

const weekId = computed(() => String(route.params.week));

if (!parseIsoWeekId(weekId.value)) {
  throw createError({
    message: t("page.news.articleNotFound"),
    statusCode: 404,
  });
}

const { data: week, error: weekError } = await useAsyncData(
  () => `news-week-${weekId.value}-${locale.value}`,
  () => getNewsWeek(weekId.value, locale.value),
  { watch: [weekId, locale] },
);

if (!week.value || week.value.items.length === 0) {
  throwEntityLoadError(weekError.value, {
    failed: t("page.news.error"),
    notFound: t("page.news.articleNotFound"),
  });
}

provideNewsMatchBlocks(
  () => `news-week-matches-${weekId.value}`,
  () => week.value?.items.map((item) => item.content) ?? [],
);

const currentWeekId = isoWeekIdFromDate(new Date());
const isCurrentWeek = computed(() => weekId.value === currentWeekId);
const range = computed(() => isoWeekUtcRange(weekId.value));

const rangeLabel = computed(() => {
  const bounds = range.value;

  if (!bounds) {
    return "";
  }

  const endInclusive = new Date(bounds.end.getTime() - 1);

  const format = new Intl.DateTimeFormat(locale.value, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  });

  return t("page.news.week.range", {
    end: format.format(endInclusive),
    start: format.format(bounds.start),
  });
});

const title = computed(() => (isCurrentWeek.value ? t("page.news.week.title") : rangeLabel.value));

setPageSeo({
  description: t("page.news.week.seoDescription", { range: rangeLabel.value }),
  title: t("page.news.week.seoTitle", { range: rangeLabel.value }),
});
</script>

<template>
  <div v-if="week" class="w-full flex flex-col gap-4">
    <HubPageHeader>
      <template #title>{{ title }}</template>
      <template #meta>
        <span>{{ t("page.home.shortNewsCount", week.items.length) }}</span>
        <span v-if="isCurrentWeek && rangeLabel" class="text-muted">{{ rangeLabel }}</span>
      </template>
    </HubPageHeader>

    <HubCard class="w-full overflow-hidden">
      <article
        v-for="item in week.items"
        :id="item.slug"
        :key="item.id"
        class="scroll-mt-header border-b border-separator px-4 py-5 last:border-b-0"
      >
        <div class="flex w-full flex-col gap-3">
          <div class="flex w-full min-w-0 flex-col gap-1">
            <p class="text-xs text-muted tabular-nums">
              {{ formatLocaleTimeAgo(new Date(item.publishedAt)) }}
            </p>
            <h2
              :lang="contentLocale(locale)"
              class="text-lg font-medium tracking-tight text-highlighted text-balance"
            >
              <a
                :href="`#${item.slug}`"
                class="decoration-dashed decoration-1 underline-offset-3 hover:underline"
              >
                {{ item.title }}
              </a>
            </h2>
            <p v-if="item.author" class="text-xs text-muted">{{ item.author }}</p>
          </div>
          <MDC :lang="contentLocale(locale)" :value="item.content" :class="NEWS_PROSE_CLASS" />
        </div>
      </article>
    </HubCard>
  </div>
</template>
