<script lang="ts" setup>
import type { NewsMentionKind } from "@sarpbc/utils";

const LATEST_NEWS = 5;

const { kind, slug } = defineProps<{
  kind: NewsMentionKind;
  slug: string;
}>();

const { t, locale } = useI18n();

const {
  data: articles,
  error,
  refresh,
} = useLazyAsyncData(
  () => `news-latest-${kind}-${slug}-${locale.value}`,
  async () => {
    const response = await getNewsMentioning({ [kind]: slug }, LATEST_NEWS, locale.value);

    return response.data;
  },
  { default: () => [], watch: [() => slug, locale] },
);

const headingId = computed(() => `${kind}-news-title`);
</script>

<template>
  <section v-if="error || articles.length > 0" :aria-labelledby="headingId">
    <HubRail>
      <template #caption>
        <h2 :id="headingId">{{ t("page.news.latest") }}</h2>
      </template>
      <HubCard v-if="error" class="flex min-h-row-stack h-row-grid items-center">
        <SErrorState :message="t('page.news.error')" @retry="refresh()" />
      </HubCard>
      <HubCard v-else>
        <NewsRow v-for="article in articles" :key="article.id" :article="article" />
      </HubCard>
    </HubRail>
  </section>
</template>
