<script setup lang="ts">
import {
  NEWS_INDEX_PATH,
  NEWS_SEO_DESCRIPTION_MAX_LENGTH,
  contentLocale,
  excerptFromNewsContent,
  isNonEmptyString,
  newsPath,
  readingTimeMinutes,
} from "@sarpbc/utils";
import { newsCoverTransitionName } from "~/utils/news-cover-transition";
import { NEWS_PROSE_CLASS } from "~/utils/news-prose-class";
import { resolveNewsType } from "~/utils/news-type-query";
import { fitSeoTitle } from "~/utils/seo-snippet";
import { buildNewsArticleJsonLd } from "~/utils/structuredData/news-article";

definePageMeta({ editorial: true });

const { locale, t } = useI18n();
const contentLang = computed(() => contentLocale(locale.value));
const { setPageSeo } = useSarpbcSeo();
const { setBreadcrumbs, setJsonLd } = useStructuredData();
const route = useRoute();
const slug = computed(() => String(route.params.slug));

const { data: article, error: articleError } = await useAsyncData(
  () => newsArticleData.key(slug.value, locale.value),
  async () => await newsArticleData.load(slug.value, locale.value),
  { watch: [slug, locale] },
);

if (!article.value) {
  throwEntityLoadError(articleError.value, {
    failed: t("page.news.error"),
    notFound: t("page.news.articleNotFound"),
  });
}

provideNewsMatchBlocks(
  () => `news-matches-${slug.value}`,
  () => (article.value ? [article.value.content] : []),
);

const newsType = computed(() => resolveNewsType(article.value?.type));
const minutes = computed(() => readingTimeMinutes(article.value?.content ?? ""));

const seoTitle = computed(() => {
  const title = article.value?.seoTitle ?? article.value?.title ?? "";

  return fitSeoTitle(t("page.news.seoTitle", { title }), title);
});

const seoDescription = computed(() => {
  const override = article.value?.seoDescription;

  if (isNonEmptyString(override)) {
    return override;
  }

  const excerpt = excerptFromNewsContent(
    article.value?.content ?? "",
    NEWS_SEO_DESCRIPTION_MAX_LENGTH,
  );

  return excerpt || t("page.news.seoDescriptionDefault");
});

watch(
  [seoTitle, seoDescription, () => article.value?.imageUrl],
  () => {
    setPageSeo({
      description: seoDescription.value,
      image: article.value?.imageUrl ?? undefined,
      title: seoTitle.value,
    });
  },
  { immediate: true },
);

const breadcrumbs = setBreadcrumbs(() =>
  article.value
    ? [
        { name: t("general.news"), unlocalizedPath: NEWS_INDEX_PATH },
        { name: article.value.title, unlocalizedPath: newsPath(article.value.slug) },
      ]
    : null,
);

const breadcrumbItems = computed(
  () => breadcrumbs.value?.map(({ name, path }) => ({ label: name, to: path })) ?? [],
);

const {
  data: related,
  error: relatedError,
  refresh: refreshRelated,
} = useLazyAsyncData(
  () => `news-related-${slug.value}-${locale.value}`,
  async () => {
    const response = await getRelatedNews(slug.value, locale.value);

    return response.data;
  },
  { default: () => [], watch: [slug, locale] },
);

setJsonLd("ld-json-news-article", () => {
  if (!article.value) {
    return null;
  }

  return buildNewsArticleJsonLd({
    author: article.value.author,
    content: article.value.content,
    imageUrl: article.value.imageUrl,
    locale: contentLang.value,
    publishedAt: article.value.publishedAt,
    slug: article.value.slug,
    title: article.value.title,
  });
});
</script>

<template>
  <HubPageBody v-if="article" caption-align="start">
    <template #caption>
      <SBreadcrumb :items="breadcrumbItems" />
    </template>
    <div class="flex w-full flex-col gap-8">
      <article v-if="newsType === 'article'" class="flex w-full flex-col gap-6">
        <div class="flex w-full max-w-2xl flex-col gap-2">
          <h1
            :lang="contentLang"
            class="text-3xl font-medium tracking-tight text-highlighted md:text-4xl text-balance"
          >
            {{ article.title }}
          </h1>
          <div class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <p v-if="article.author">{{ article.author }}</p>
            <p class="tabular-nums">
              {{ longDateTimeFormatter(locale).format(new Date(article.publishedAt)) }}
            </p>
            <p>{{ t("page.news.readingTime", { minutes: minutes }) }}</p>
          </div>
        </div>
        <HubCrossCard v-if="article.imageUrl" class="w-full">
          <div
            class="aspect-[2/1] w-full overflow-hidden bg-elevated"
            :style="{ viewTransitionName: newsCoverTransitionName(article.slug) }"
          >
            <NuxtImg
              :src="article.imageUrl"
              :alt="article.title"
              width="1200"
              height="600"
              sizes="(max-width: 768px) 100vw, 768px"
              class="h-full w-full object-cover"
            />
          </div>
        </HubCrossCard>
        <MDC
          :lang="contentLang"
          :value="article.content"
          :class="[
            NEWS_PROSE_CLASS,
            'max-w-2xl text-lg leading-relaxed [&>:first-child]:mt-0 [&>:last-child]:mb-0',
          ]"
        />
      </article>

      <article v-else class="w-full flex flex-col gap-4">
        <div class="flex w-full flex-col gap-1">
          <h1
            :lang="contentLang"
            class="text-3xl font-medium tracking-tight text-highlighted md:text-4xl text-balance"
          >
            {{ article.title }}
          </h1>
          <div class="flex w-full flex-row items-center justify-between gap-3 text-xs text-muted">
            <p v-if="article.author">{{ article.author }}</p>
            <span v-else aria-hidden="true" />
            <p class="shrink-0 tabular-nums">
              {{ longDateTimeFormatter(locale).format(new Date(article.publishedAt)) }}
            </p>
          </div>
        </div>
        <div
          v-if="article.imageUrl"
          class="w-full overflow-hidden"
          :style="{ viewTransitionName: newsCoverTransitionName(article.slug) }"
        >
          <NuxtImg
            :src="article.imageUrl"
            :alt="article.title"
            width="1200"
            height="630"
            sizes="(max-width: 768px) 100vw, 768px"
            class="w-full max-h-96 object-cover"
          />
        </div>
        <MDC :lang="contentLang" :value="article.content" :class="NEWS_PROSE_CLASS" />
      </article>

      <DiscussionCommentThread target-type="newsArticle" :target-id="article.id" flush-top />

      <section v-if="relatedError || related.length > 0" aria-labelledby="news-related-title">
        <HubRail>
          <template #caption>
            <h2 id="news-related-title">{{ t("page.news.related") }}</h2>
          </template>
          <HubCard v-if="relatedError" class="flex min-h-row-stack h-row-grid items-center">
            <SErrorState :message="t('page.news.error')" @retry="refreshRelated()" />
          </HubCard>
          <HubCard v-else>
            <NewsRow v-for="item in related" :key="item.id" :article="item" />
          </HubCard>
        </HubRail>
      </section>
    </div>
  </HubPageBody>
</template>
